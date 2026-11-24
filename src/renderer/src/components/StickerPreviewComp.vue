<script setup lang="ts">
import StickerTooltip from '@root/src/renderer/src/components/tooltip/StickerTooltip.vue'
import { VueCompData } from '@root/src/renderer/src/function/elements/vueComp'
import { Sticker } from '@root/src/renderer/src/function/model/sticker'
import { vTooltip } from '@renderer/function/utils/vcmd'
import { computed, useTemplateRef, watchEffect } from 'vue'

const { sticker } = defineProps<{ sticker: Sticker }>()

function customStickerTooltip(): VueCompData<typeof StickerTooltip> {
	return {
		comp: StickerTooltip,
		props: { sticker },
	}
}

const imgDom = useTemplateRef<HTMLImageElement>('img')

const resource = computed(() => sticker.resource)

watchEffect(async () => {
	if (resource.value.state !== 'ok') await resource.value.loading()
})

function updateSticker() {
	if (sticker.width) return
	if (!imgDom.value) return

	sticker.width = imgDom.value.naturalWidth
	sticker.height = imgDom.value.naturalHeight
}
</script>

<template>
	<span v-tooltip="customStickerTooltip">
		<font-awesome-icon
			v-if="resource.state === 'loading'"
			:icon="['fas', 'spinner']"
			spin
		/>
		<font-awesome-icon
			v-else-if="
				resource.state === 'fail' || resource.state === 'expiration'
			"
			:icon="['fas', 'face-dizzy']"
		/>
		<img
			v-else
			ref="dom"
			loading="lazy"
			@load="updateSticker"
			:src="resource.url"
			:alt="sticker.name"
		/>
	</span>
</template>
