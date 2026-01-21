export const messageTypes = ["TRAVERSE_AND_MAP_NODES", "MAP_LETTER_BOXES", "EXPORT", "EXPORT_COPIED"] as const;

export type MessageKeys = (typeof messageTypes)[number];

export type GroupBox = {
	f: 0 | 1;
	x: number;
	y: number;
	w: number;
	h: number;
	_: (LetterBox | GroupBox)[];
};

export type LetterBox = {
	x: number;
	y: number;
	w: number;
	h: number;
	c: string;
	tid: string;
	i: number;
};
