import { GroupBox, LetterBox, MessageKeys, messageTypes } from "../shared/message";

type TextNodeData = { printableCharacters: string; originalName: string; originalHeight: number };

export default function () {
	figma.showUI(__html__, { width: 300, height: 260, themeColors: true });

	figma.ui.onmessage = async (message) => {
		const type = message.type as MessageKeys;
		if (typeof type !== "string" || !messageTypes.includes(type)) return;
		figma.ui.postMessage({
			type: "LOCK",
		});
		try {
			if (type === "TRAVERSE_AND_MAP_NODES") {
				const selection = figma.currentPage.selection;
				if (selection.length !== 1) {
					figma.notify("Please select a single frame node.");
					return;
				}
				const node = selection[0];
				if (node.type !== "FRAME") {
					figma.notify("Please select a frame node.");
					return;
				}

				const rootFrame = node;
				figma.currentPage.selection = [];

				const textNodesMap = new Map<string, TextNodeData>();

				const loadedFonts = new Set<string>();

				const traverse = async (node: SceneNode) => {
					if (node.type === "TEXT") {
						const id = `<#$tlbe$#${node.id}#>`;
						textNodesMap.set(id, {
							printableCharacters: node.characters.replace(/\s/g, ""),
							originalName: node.name,
							originalHeight: node.height,
						});
						const fontNames = node.getRangeAllFontNames(0, node.characters.length);
						for (const fontName of fontNames) {
							const fontKey = `${fontName.family}-${fontName.style}`;
							if (!loadedFonts.has(fontKey)) {
								await figma.loadFontAsync(fontName);
								loadedFonts.add(fontKey);
							}
						}
						node.textDecoration = "NONE";
						node.name = id;
						figma.currentPage.selection = figma.currentPage.selection.concat(node);
					}
					if ("children" in node) {
						for (const child of node.children) {
							await traverse(child);
						}
					}
				};

				await traverse(rootFrame);

				await figma.clientStorage.setAsync("textNodesMap", Object.fromEntries(textNodesMap.entries()));
				await figma.clientStorage.setAsync("rootFrame", rootFrame.id);
				figma.notify("1. Done");
			} else if (type === "MAP_LETTER_BOXES") {
				const textNodes = await figma.clientStorage.getAsync("textNodesMap");
				const rootFrameId = await figma.clientStorage.getAsync("rootFrame");
				if (!textNodes) {
					figma.notify("No text nodes map found. Please run step 1 first.");
					return;
				}
				if (!textNodes || Object.keys(textNodes).length === 0) {
					figma.notify("Please select the text nodes to map letter boxes.");
					return;
				}
				if (!rootFrameId || typeof rootFrameId !== "string") {
					figma.notify("No root frame found. Please run step 1 first.");
					return;
				}
				const rootFrame = await figma.getNodeByIdAsync(rootFrameId);
				if (!rootFrame || rootFrame.type !== "FRAME") {
					figma.notify("Root frame not found or invalid. Please run step 1 again.");
					return;
				}
				figma.currentPage.selection = [rootFrame];

				const textNodesMap = new Map<string, TextNodeData>(Object.entries(textNodes));
				const layout: (LetterBox | GroupBox)[] = [];

				const traverse = (node: SceneNode): (LetterBox | GroupBox)[] => {
					if (node.name && node.name.startsWith("<#$tlbe$#") && node.name.endsWith("#>")) {
						const nodeData = textNodesMap.get(node.name);
						if (!nodeData) {
							figma.notify(`No matching text node found for ${node.name}`);
							return [];
						}
						if (!(node.type === "GROUP" || node.type === "VECTOR")) {
							figma.notify(`Node ${node.id} must be a GROUP or VECTOR node.`);
							return [];
						}
						const { printableCharacters, originalName, originalHeight } = nodeData;
						node.resize(node.width, originalHeight);
						if (node.type === "GROUP") {
							if (node.children.length !== printableCharacters.length) {
								figma.notify(
									`Mismatch in letter box count for ${originalName}. Expected ${printableCharacters.length}, found ${node.children.length}`,
								);
								return [];
							}
							if (!node.children.every((child) => child.type === "VECTOR")) {
								figma.notify(`All children of group ${originalName} must be vector nodes.`);
								return [];
							}
							const groupLetters = Array.from(node.children)
								.reverse()
								.map((child, index) => mapLetterBox(child, printableCharacters[index]));
							return [
								{
									top: node.y,
									left: node.x,
									width: node.width,
									height: node.height,
									children: groupLetters,
								},
							];
						} else if (node.type === "VECTOR") {
							if (printableCharacters.length !== 1) {
								figma.notify(
									`Mismatch in printableCharacters count for ${originalName}. Expected 1, found ${printableCharacters.length}`,
								);
								return [];
							}
							return [mapLetterBox(node, printableCharacters[0])];
						}
					} else if (node.type === "GROUP" || node.type === "FRAME") {
						const children = node.children.flatMap(traverse);
						return [
							{
								top: node.y,
								left: node.x,
								width: node.width,
								height: node.height,
								children: children,
							},
						];
					} else {
						console.warn(node.type, "is not a group or frame node.");
						return [];
					}
					return [];
				};

				const mapLetterBox = (node: VectorNode, character: string): LetterBox => {
					return {
						left: node.x,
						top: node.y,
						width: node.width,
						height: node.height,
						character,
					};
				};

				layout.push(...traverse(rootFrame));

				console.log("Mapped Layout:", layout);

				figma.notify("3. Done");
			}
		} finally {
			figma.ui.postMessage({
				type: "UNLOCK",
			});
		}
	};
}
