<script lang="ts">
	import { onMount } from "svelte";
	import { type MessageKeys } from "../shared/message";

	let locked = $state(false);

	const post = (type: MessageKeys) => {
		parent.postMessage(
			{
				pluginMessage: {
					type,
				},
			},
			'*',
		);
	}

	onMount(() => {
		const onMessage = (event: MessageEvent) => {
			let message = event.data.pluginMessage;
	
			if (message.type === 'LOCK') {
				locked = true;
			} else if (message.type === 'UNLOCK') {
				locked = false;
			} else if (message.type === 'EXPORT_DONE') {
				const data = message.data as string;
				import("copy-to-clipboard").then((module) => {
					module.default(data);
					post('EXPORT_COPIED');
				});
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	})
</script>

<div>
	<button disabled={locked} onclick={() => post('TRAVERSE_AND_MAP_NODES')}>
		1. Traverse & map text nodes
	</button>
	<p>2. RMB &rarr; Outline stroke</p>
	<button disabled={locked} onclick={() => post('MAP_LETTER_BOXES')}>
		3. Map letter boxes
	</button>
	<button disabled={locked} onclick={() => post('EXPORT')}>
		4. Export to JSON
	</button>
</div>

<style>
	button {
		display: block;
		border-radius: 5px;
		border: 1px solid var(--figma-color-border);
		padding: 0 7px;
		line-height: 22px;
		text-decoration: none;
		color: var(--figma-color-text);
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>