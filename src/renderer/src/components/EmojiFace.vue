<!--
 * @FileDescription: Emoji 表情
 * @Author: Mr.Lee
 * @Date: 2025/08/30
 * @Version: 1.0
-->
<script setup lang="ts">
import { Emoji } from '@root/src/renderer/src/function/model/emoji'
import { computed, watchEffect } from 'vue'

const { emoji } = defineProps<{
	emoji?: Emoji
}>()

const resource = computed(() => {
	if (emoji?.type !== 'image') return undefined
	return emoji.content
})

watchEffect(async () => {
	if (resource.value?.state !== 'ok') await resource.value?.loading()
})
</script>

<template>
	<font-awesome-icon
		v-if="!emoji?.content"
		:icon="['fas', 'face-grin-wide']"
		:title="$t('表情')"
		class="emoji-face"
	/>
	<span
		v-else-if="emoji.type === 'text'"
		:title="emoji.name"
		class="emoji-face"
	>
		{{ emoji.content }}
	</span>
	<template v-else>
		<font-awesome-icon
			v-if="resource?.state !== 'ok'"
			class="emoji-face"
			:icon="['fas', 'spinner']"
			:title="emoji.name"
			spin
		/>
		<img
			v-else
			class="emoji-face"
			loading="lazy"
			:title="emoji.name"
			:src="resource.url"
			alt=""
		/>
	</template>
</template>
