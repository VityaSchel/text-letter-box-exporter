<script lang="ts">
	import { onMount } from "svelte";

	let locked = $state(false);
	$inspect(locked)

	onMount(() => {
		const onMessage = (event: MessageEvent) => {
			let message = event.data.pluginMessage;
	
			if (message.type === 'LOCK') {
				locked = true;
			} else if (message.type === 'UNLOCK') {
				locked = false;
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	})
</script>

<div>
	<button disabled={locked} onclick={() => {
		parent.postMessage(
			{
				pluginMessage: {
					type: 'TRAVERSE_AND_MAP_NODES',
				},
			},
			'*',
		);
	}}>
		1. Traverse & map text nodes
	</button>
	<p>2. RMB &rarr; Outline stroke</p>
	<button disabled={locked} onclick={() => {
		parent.postMessage(
			{
				pluginMessage: {
					type: 'MAP_LETTER_BOXES',
				},
			},
			'*',
		);
	}}>
		3. Map letter boxes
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