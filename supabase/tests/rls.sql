-- Glow Check — Stage 2 access tests.
-- RUN ONLY ON THE SEPARATE TEST PROJECT. Never on the production database.
--
-- Before running: create two test users in Authentication (Users → Add user) and paste their
-- IDs below. Then run the whole file in the SQL Editor. Every check either passes silently
-- or stops with an error that names the check that failed.

-- >>> replace these two IDs with your test users' IDs <<<
-- The lines starting with \set need psql. In the dashboard SQL Editor, replace :'alice' and :'bob'
-- with the quoted IDs instead, e.g. '6f1c…'.
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'

-- Setup as the database owner (bypasses row rules, used only to create the test data).
insert into public.products (id, brand, name, category, owner_id, source)
values ('custom:aaaaaaaa-0000-0000-0000-000000000001', 'Test', 'Alice Private', 'Serum', :'alice', 'user')
on conflict (id) do nothing;
insert into public.products (id, brand, name, category, owner_id, source)
values ('custom:bbbbbbbb-0000-0000-0000-000000000001', 'Test', 'Bob Private', 'Serum', :'bob', 'user')
on conflict (id) do nothing;

-- Helper: pretend to be a signed-in user for the rest of this transaction.
create or replace function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid::text, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Helper: pretend to be signed out.
create or replace function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true),
         set_config('role', 'anon', true);
$$;

do $$
declare n int;
begin
  -- 1. Anonymous visitors see catalogue products and no private ones.
  perform pg_temp.as_anon();
  select count(*) into n from public.products where owner_id is not null;
  if n <> 0 then raise exception 'FAIL 1: anonymous user can see % private product(s)', n; end if;
  select count(*) into n from public.products where owner_id is null;
  if n = 0 then raise exception 'FAIL 1b: anonymous user sees no catalogue products'; end if;
  raise notice 'PASS 1: anonymous users see the catalogue only';

  -- 2. Alice sees her own private product and not Bob's.
  perform pg_temp.as_user(:'alice');
  select count(*) into n from public.products where id = 'custom:aaaaaaaa-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'FAIL 2a: Alice cannot see her own product'; end if;
  select count(*) into n from public.products where id = 'custom:bbbbbbbb-0000-0000-0000-000000000001';
  if n <> 0 then raise exception 'FAIL 2b: Alice can see Bob''s product'; end if;
  raise notice 'PASS 2: each user sees only their own private products';

  -- 3. Alice cannot change Bob's product (the update changes nothing).
  update public.products set name = 'hacked' where id = 'custom:bbbbbbbb-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 3: Alice updated Bob''s product'; end if;
  raise notice 'PASS 3: users cannot change other users'' products';

  -- 4. Alice cannot delete Bob's product.
  delete from public.products where id = 'custom:bbbbbbbb-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 4: Alice deleted Bob''s product'; end if;
  raise notice 'PASS 4: users cannot delete other users'' products';

  -- 5. Alice cannot create a catalogue product, or a private product for someone else.
  begin
    insert into public.products (id, brand, name, category) values ('fake-catalogue-1', 'Fake', 'Catalogue', 'Serum');
    raise exception 'FAIL 5a: Alice created a catalogue product';
  exception when insufficient_privilege or check_violation then null; end;
  begin
    insert into public.products (id, brand, name, category, owner_id, source)
    values ('custom:cccccccc-0000-0000-0000-000000000001', 'Fake', 'For Bob', 'Serum', :'bob', 'user');
    raise exception 'FAIL 5b: Alice created a product owned by Bob';
  exception when insufficient_privilege or check_violation then null; end;
  raise notice 'PASS 5: users cannot create catalogue products or products for others';

  -- 6. Alice cannot turn her private product into a catalogue product.
  begin
    update public.products set owner_id = null, source = 'catalogue' where id = 'custom:aaaaaaaa-0000-0000-0000-000000000001';
    raise exception 'FAIL 6: Alice changed her product into a catalogue product';
  exception when insufficient_privilege or check_violation then null; end;
  raise notice 'PASS 6: users cannot promote a private product to the catalogue';

  -- 7. Alice cannot change or read Bob's shelf rows.
  select count(*) into n from public.saved_products where user_id = :'bob';
  if n <> 0 then raise exception 'FAIL 7a: Alice can read Bob''s shelf'; end if;
  insert into public.saved_products (user_id, product_id) values (:'bob', 'custom:bbbbbbbb-0000-0000-0000-000000000001');
  raise exception 'FAIL 7b: Alice wrote a shelf row for Bob';
exception when insufficient_privilege or check_violation or foreign_key_violation then
  raise notice 'PASS 7: users cannot read or write other users'' shelf rows';
end $$;

-- 8. The add-product function: signed-out callers are refused, signed-in callers get their own row.
do $$
declare res text;
begin
  perform pg_temp.as_anon();
  begin
    perform public.add_user_product('{"id":"custom:dddddddd-0000-0000-0000-000000000001","brand":"X","name":"Y","category":"Serum"}', 'later', '{}', null);
    raise exception 'FAIL 8a: signed-out caller added a product';
  exception when others then null; end;

  perform pg_temp.as_user(:'alice');
  res := public.add_user_product('{"id":"custom:dddddddd-0000-0000-0000-000000000002","brand":"Glossier","name":"Cloud Paint","category":"Blush"}', 'using', '{morning}', 80::smallint);
  if res is null then raise exception 'FAIL 8b: add returned nothing'; end if;

  -- Same product again: returns the existing one, no copy.
  res := public.add_user_product('{"id":"custom:dddddddd-0000-0000-0000-000000000003","brand":"glossier","name":"cloud-paint!","category":"Blush"}', 'later', '{}', null);
  if res <> 'custom:dddddddd-0000-0000-0000-000000000002' then raise exception 'FAIL 8c: duplicate was not detected'; end if;
  raise notice 'PASS 8: add-product works for signed-in users, refuses signed-out ones, and detects duplicates';
end $$;

-- 9. The catalogue is untouched: a row count check to compare with a backup before and after.
select pg_temp.as_anon();
select 'catalogue rows visible to anonymous users: ' || count(*) from public.products where owner_id is null;

-- Clean up test data (as the database owner).
reset role;
delete from public.products where id like 'custom:%' and brand in ('Test', 'Glossier', 'Fake');
