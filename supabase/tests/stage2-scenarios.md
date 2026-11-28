# Stage 2 test scenarios (run on the "glow base" test project only)

Each scenario needs: the migrations applied, the grants applied (0008, once approved), two test accounts (A and B), and the app connected via `.env.local`.

| # | Scenario | How to check | Expected |
|---|----------|--------------|----------|
| 1 | Search catalogue, add to Shelf | Sign in as A, Shelf → Add a product → type a catalogue name → pick it → Owned | It appears under Owned; the row exists in `saved_products` for A |
| 2 | Enter a product by hand | Add a product → Enter it yourself → brand + name + category → Continue → Using / Morning | It appears under Using now; `products` has a row with `source = 'user'` and `owner_id = A` |
| 3 | Saved across devices | Repeat 2, then sign in as A in a second browser (or private window) | The product shows in both, with the same status and routine |
| 4 | Edit, remove, routines | Edit details; change status; set Evening; remove and re-add | Changes appear on both devices; routine lists update |
| 5 | Not on Explore | Open Explore and search for the product name | It does not appear; `getAllProducts` is catalogue-only |
| 6 | No duplicates | Enter the same brand and name twice, once with different capitals and punctuation | The duplicate prompt appears; no second row is created in `products` |
| 7 | Private to the user | Sign in as B, search for A's product | B can't find it; directly querying it as B returns nothing |
| 8 | Catalogue unchanged | Anonymous visitor: browse Explore and a product page | Catalogue loads from the database, not from sample data |
| 9 | Offline save | Turn off the network, change a status, turn it back on | The change saves once back online; status line shows "offline" first |
| 10 | Sign-out with unsaved changes | Go offline, change something, try to sign out | Sign-out is refused; discard or wait works |

## Known issues to fix before committing
- If a hand-entered product matches an existing one and the user chooses "No, it's a different product", the database merges it into the existing product (the same name is already stored). The app keeps the new local ID, so one ghost entry can appear until reload. Fix: have the controller re-map the local ID to the returned ID.
