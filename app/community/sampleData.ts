// SAMPLE DATA FOR LAYOUT ONLY. These people, creators and activity are made up.
// They are not real accounts, real creators, or endorsements of any product.

export type SamplePerson = {
  username: string;
  skin: string;
  bio: string;
  isPrivate: boolean;
  shelf: { name: string; status: 'Using' | 'Owned' | 'Wishlist' }[];
};

export type SampleCreator = {
  username: string;
  focus: string;
  collections: { title: string; count: number; href: string }[];
  disclosure: 'none' | 'gifted' | 'sponsored' | 'affiliate';
};

export const SAMPLE_FRIENDS: SamplePerson[] = [
  {
    username: 'sample_maya',
    skin: 'Dry',
    bio: 'Sample profile. Loves a good cream.',
    isPrivate: false,
    shelf: [
      { name: 'Hydro Boost Water Gel', status: 'Using' },
      { name: 'Daily Moisturizer', status: 'Owned' },
      { name: 'Cloud Paint', status: 'Wishlist' },
    ],
  },
  {
    username: 'sample_jo',
    skin: 'Oily',
    bio: 'Sample profile. Sunscreen first.',
    isPrivate: true,
    shelf: [
      { name: 'Lightweight sunscreen', status: 'Using' },
      { name: 'Gel cleanser', status: 'Owned' },
    ],
  },
];

export const SAMPLE_CREATORS: SampleCreator[] = [
  {
    username: 'sample_creator_one',
    focus: 'Everyday makeup for sensitive skin',
    collections: [
      { title: 'Everyday Makeup', count: 6, href: '/c/foundation' },
      { title: 'Top Lip Products', count: 4, href: '/c/lip' },
    ],
    disclosure: 'gifted',
  },
  {
    username: 'sample_creator_two',
    focus: 'Skincare for oily skin',
    collections: [{ title: 'Skincare Favourites', count: 8, href: '/c/moisturizer' }],
    disclosure: 'none',
  },
];

export const SAMPLE_FEED = [
  { who: 'sample_maya', text: 'Ranked Hydro Boost Water Gel #1 in Moisturizers', when: 'Sample · 2h ago', product: 'Hydro Boost' },
  { who: 'sample_creator_one', text: 'Shared a collection: Everyday Makeup (6 products)', when: 'Sample · yesterday', product: 'Moisturizer' },
  { who: 'sample_jo', text: 'Added a sunscreen to Using now', when: 'Sample · 3 days ago', product: 'Sunscreen' },
];

export const DISCLOSURE_LABEL: Record<SampleCreator['disclosure'], string> = {
  none: 'No sponsorship shown',
  gifted: 'Includes gifted products',
  sponsored: 'Includes sponsored products',
  affiliate: 'Includes affiliate links',
};
