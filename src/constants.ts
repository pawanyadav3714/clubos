export const DEFAULT_PROFILE_PIC = "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix&backgroundColor=e2e8f0";

export const OFFICIAL_CLUBS = [
  'Sandhan Club',
  'Code Hack Club',
  'Science & Innovation Club (SIC)',
  'Entrepreneurship Cell (E-Cell)',
  'Sports Club',
  'Arts & Cultural Society',
  'Rang Srijan',
  'Literary Club',
  'Eco Club',
  'National Service Scheme (NSS)',
  'Unnat Bharat Abhiyan (UBA)',
  'Udaan Bharat',
  "Institution's Innovation Council (IIC)",
  'Prahari Club',
] as const;

export type OfficialClub = (typeof OFFICIAL_CLUBS)[number];

export const POSTS = [
  'Video Editing',
  'Graphic Designing',
  'Poster Designing',
  'Club Management',
  'Club Volunteer',
  'Video Shooting',
  'Video Maker',
  'Event Organiser'
];
