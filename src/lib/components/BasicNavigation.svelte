<!-- top-left links to the documents; hidden in print -->
<script lang="ts">
	import { base } from '$app/paths'; // the site's sub-path in a static build, e.g. /vellum
</script>

<nav>
	<a href="{base}/letter">letter</a>
	<a href="{base}/homework">homework</a>
	<a href="{base}/report">report</a>
	<a href="{base}/article">article</a>
</nav>

<style>
	nav {
		position: fixed;
		margin: 0;
		margin-left: 0.5rem;
		padding: 0;
		top: 0;
		left: 0;
		z-index: 90;
	}
	a {
		text-decoration: none;
		color: #fdfdfd;
	}

	@media print {
		nav {
			display: none;
		}
	}
</style>
