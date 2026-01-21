import { GroupBox, LetterBox, MessageKeys, messageTypes } from "../shared/message";

type TextNodeData = {
	printableCharacters: string;
	links: { start: number; end: number; url: string }[];
	originalName: string;
	originalHeight: number;
};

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
							links: node
								.getStyledTextSegments(["hyperlink"])
								.filter((node) => node.hyperlink && node.hyperlink.type === "URL")
								.map((segment) => {
									const adjustedStart =
										segment.start -
										(node.characters.substring(0, segment.start).match(/\s/g)?.length || 0);
									const adjustedEnd =
										segment.end -
										(node.characters.substring(0, segment.end).match(/\s/g)?.length || 0);
									return {
										start: adjustedStart,
										end: adjustedEnd,
										url: segment.hyperlink.value,
									};
								}),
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
				const exportedLinks: { tid: string; start: number; end: number; url: string }[] = [];

				const resize = (node: SceneNode) => {
					if (node.name && node.name.startsWith("<#$tlbe$#") && node.name.endsWith("#>")) {
						const nodeData = textNodesMap.get(node.name);
						if (!nodeData) {
							figma.notify(`No matching text node found for ${node.name}`);
							return;
						}
						if (!(node.type === "GROUP" || node.type === "VECTOR")) {
							figma.notify(`Node ${node.id} must be a GROUP or VECTOR node.`);
							return;
						}
						const { originalHeight } = nodeData;
						node.resize(node.width, originalHeight);
					} else if (node.type === "GROUP" || node.type === "FRAME") {
						node.children.forEach(resize);
					}
				};

				const traverse = (node: SceneNode): (LetterBox | GroupBox)[] => {
					if (node.name && node.name.startsWith("<#$tlbe$#") && node.name.endsWith("#>")) {
						const tid = node.name;
						const nodeData = textNodesMap.get(tid);
						if (!nodeData) {
							figma.notify(`No matching text node found for ${tid}`);
							return [];
						}
						if (!(node.type === "GROUP" || node.type === "VECTOR")) {
							figma.notify(`Node ${node.id} must be a GROUP or VECTOR node.`);
							return [];
						}
						const { printableCharacters, originalName, links } = nodeData;
						exportedLinks.push(
							...links.map((l) => ({
								tid,
								start: l.start,
								end: l.end,
								url: l.url,
							})),
						);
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
								.map((child, index) => mapLetterBox(child, printableCharacters, index, tid));
							return [
								{
									f: 0,
									x: node.x,
									y: node.y,
									w: node.width,
									h: node.height,
									_: groupLetters,
								},
							];
						} else if (node.type === "VECTOR") {
							if (printableCharacters.length !== 1) {
								figma.notify(
									`Mismatch in printableCharacters count for ${originalName}. Expected 1, found ${printableCharacters.length}`,
								);
								return [];
							}
							return [mapLetterBox(node, printableCharacters, 0, tid)];
						}
					} else if (node.type === "GROUP" || node.type === "FRAME") {
						const children = node.children.flatMap(traverse);
						return children.length
							? [
									{
										f: node.type === "FRAME" ? 1 : 0,
										x: node.x,
										y: node.y,
										w: node.width,
										h: node.height,
										_: children,
									},
								]
							: [];
					} else {
						console.warn(node.type, "is not a group or frame node.");
						return [];
					}
					return [];
				};

				const mapLetterBox = (
					node: VectorNode,
					printableCharacters: string,
					index: number,
					tid: string,
				): LetterBox => {
					const character = printableCharacters[index];
					return {
						x: node.x,
						y: node.y,
						w: node.width,
						h: node.height,
						c: character,
						tid,
						i: index,
					};
				};

				resize(rootFrame);
				layout.push(...traverse(rootFrame));

				await figma.clientStorage.setAsync("mappedLayout", layout);
				await figma.clientStorage.setAsync("mappedLinks", exportedLinks);

				figma.notify("3. Done");
			} else if (type === "EXPORT") {
				const layout = await figma.clientStorage.getAsync("mappedLayout");
				const links = (await figma.clientStorage.getAsync("mappedLinks")) ?? [];
				figma.ui.postMessage({
					type: "EXPORT_DONE",
					data: JSON.stringify({ layout, links }),
				});
			} else if (type === "EXPORT_COPIED") {
				figma.notify("Exported data copied to clipboard.");
			}
		} finally {
			figma.ui.postMessage({
				type: "UNLOCK",
			});
		}
	};
}
