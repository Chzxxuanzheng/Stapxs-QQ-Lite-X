<script setup lang="ts">
import { VideoSeg } from '@renderer/function/model/segs'
import { shallowRef } from 'vue'

const { seg } = defineProps<{
	seg: VideoSeg
}>()

/**
 * 资源就绪后可直接使用的地址
 */
const sourceUrl = shallowRef('')

/**
 * 解析资源地址，资源未就绪时先触发加载
 * @returns 可用的资源地址，失败返回 undefined
 */
async function resolveUrl(): Promise<string | undefined> {
	const resource = seg.resource
	if (!resource) return undefined
	if (resource.state !== 'ok') {
		try {
			await resource.loading()
		} catch {
			return undefined
		}
	}
	if (resource.state !== 'ok') return undefined
	return resource.url
}

async function init() {
	const url = await resolveUrl()
	if (url) sourceUrl.value = url
}

void init()
</script>

<template>
	<div class="msg-video" :class="{ 'msg-inline': seg.inline }">
		<video
			v-if="sourceUrl"
			:src="sourceUrl"
			playsinline
			controls
			muted
			autoplay
		>
			现在还有不支持 video tag 的浏览器吗？
		</video>
		<template v-else>
			{{ $t('视频加载中') }}
		</template>
	</div>
</template>
