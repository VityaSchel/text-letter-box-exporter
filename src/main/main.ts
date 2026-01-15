type TextNodeData = { printableCharacters: string; originalName: string; originalHeight: number };

const messageTypes = ["TRAVERSE_AND_MAP_NODES", "MAP_LETTER_BOXES"] as const;

export type MessageKeys = (typeof messageTypes)[number];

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
				figma.notify("1. Done");
			} else if (type === "MAP_LETTER_BOXES") {
				const textNodes = await figma.clientStorage.getAsync("textNodesMap");
				if (!textNodes) {
					figma.notify("No text nodes map found. Please run step 1 first.");
					return;
				}
				if (!textNodes || Object.keys(textNodes).length === 0) {
					figma.notify("Please select the text nodes to map letter boxes.");
					return;
				}

				const textNodesMap = new Map<string, TextNodeData>(Object.entries(textNodes));

				const nodes = figma.currentPage.selection.filter(
					(node) => node.type === "VECTOR" || node.type === "GROUP",
				);
				for (const node of nodes) {
					const nodeData = textNodesMap.get(node.name);
					if (!nodeData) {
						figma.notify(`No matching text node found for ${node.name}`);
						break;
					}
					const { printableCharacters, originalName, originalHeight } = nodeData;
					node.resize(node.width, originalHeight);
					if (node.type === "GROUP") {
						if (node.children.length !== printableCharacters.length) {
							figma.notify(
								`Mismatch in letter box count for ${originalName}. Expected ${printableCharacters.length}, found ${node.children.length}`,
							);
							break;
						}
					} else if (node.type === "VECTOR" && printableCharacters.length !== 1) {
						figma.notify(
							`Mismatch in letter box count for ${originalName}. Expected ${printableCharacters.length}, found 1`,
						);
						break;
					}
				}

				figma.notify("3. Done");
			}
		} finally {
			figma.ui.postMessage({
				type: "UNLOCK",
			});
		}
	};
}
