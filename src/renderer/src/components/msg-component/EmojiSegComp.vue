<script setup lang="ts">
import { EmojiSeg } from '@renderer/function/model/segs'
import EmojiFace from '@renderer/components/EmojiFace.vue'

const { seg } = defineProps<{
	seg: EmojiSeg
}>()
</script>

<template>
	<span class="msg-face msg-inline"><EmojiFace :emoji="seg.face" /></span>
</template>
