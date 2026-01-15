export const messageTypes = ["TRAVERSE_AND_MAP_NODES", "MAP_LETTER_BOXES", "EXPORT"] as const;

export type MessageKeys = (typeof messageTypes)[number];

export type GroupBox = {
	top: number;
	left: number;
	width: number;
	height: number;
	children: (LetterBox | GroupBox)[];
};

export type LetterBox = {
	top: number;
	left: number;
	width: number;
	height: number;
	character: string;
};