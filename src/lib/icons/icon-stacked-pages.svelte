<!-- two pages, one behind the other, the front one with three text lines: saved documents -->
<script lang="ts">
	let { ...rest } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" {...rest}>
	<!-- back page: only its top and right edge show -->
	<path d="M8 4V3.5A1.5 1.5 0 0 1 9.5 2h9A1.5 1.5 0 0 1 20 3.5v13a1.5 1.5 0 0 1-1.5 1.5H18" />
	<!-- front page -->
	<rect x="4" y="6" width="14" height="16" rx="1.5" />
	<path d="M7.5 11h7M7.5 14h7M7.5 17h4.5" />
</svg>
