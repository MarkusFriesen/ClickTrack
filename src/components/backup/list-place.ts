// Where the person was in the list of clicktracks when they opened one: coming back from the editor, the search and
// the row are there again. Kept for one return only.

export interface ListPlace {
  query: string;
  songId: number;
  arrangementId: number;
}

let place: ListPlace | null = null;

export const rememberPlace = (next: ListPlace) => {
  place = next;
};
export const lastPlace = (): ListPlace | null => place;
export const forgetPlace = () => {
  place = null;
};
