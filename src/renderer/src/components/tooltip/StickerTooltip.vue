<template>
	<ImgSegComp class="custom-face-tooltip" :seg="imgSeg" pos="alone" />
</template>

<script setup lang="ts">
import ImgSegComp from '@root/src/renderer/src/components/msg-component/ImgSegComp.vue'
import { ImgSeg } from '@root/src/renderer/src/function/model/segs'
import { Sticker } from '@root/src/renderer/src/function/model/sticker'

const { sticker } = defineProps<{ sticker: Sticker }>()

const imgSeg = new ImgSeg({
	type: 'image',
	resource: sticker.resource.serialize(),
	isFace: true,
	width: sticker.width,
	height: sticker.height,
})
</script>

<style scoped lang="css">
.tooltip-enter-active,
.tooltip-leave-active {
	transition:
		opacity 0.2s,
		transform 0.2s;
	transform-origin: bottom;
}
.tooltip-enter-from,
.tooltip-leave-to {
	opacity: 0;
	transform: translate(-50%, calc(-100% - 0.8rem)) scale(0.5) scaleY(0);
}
.tooltip-enter-to,
.tooltip-leave-from {
	opacity: 1;
	transform: translate(-50%, calc(-100% - 0.8rem)) scale(0.5) scaleY(1);
}
</style>
