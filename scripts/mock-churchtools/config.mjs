// Where the fake ChurchTools listens, and the address it puts into its links.
export const PORT = Number(process.env.MOCK_PORT) || 4000;
export const PUBLIC_URL = process.env.MOCK_PUBLIC_URL || `http://localhost:${PORT}`;
