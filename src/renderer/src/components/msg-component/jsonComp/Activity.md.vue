<template>
	<div class="msg-json" v-if="success" @click="openLink(data.jumpUrl ?? '')">
		<p>{{ data.title }}</p>
		<img :src="data.img" alt="" />
		<div class="bottom-bar">
			<img :src="data.icon" alt="" />
			<span>{{ data.name }}</span>
		</div>
	</div>
	<span v-else class="msg-unknown">{{
		'( ' + $t('加载失败') + ': ' + seg.id + ' )'
	}}</span>
</template>

<script setup lang="ts">
import { logger } from '@renderer/function/base'
import { JsonSeg } from '@renderer/function/model/segs'
import { openLink } from '@renderer/function/utils/appUtil'
import * as z from 'zod'

const { seg } = defineProps<{
	seg: JsonSeg
}>()

const feed = z
	.object({
		app: z.literal('com.tencent.activity.md'),
		meta: z.object({
			activity: z.object({
				desc: z.string(),
				preview: z.string(),
				tagIcon: z.string(),
				tag: z.string(),
				jumpUrl: z.object({
					pcJumpUrl: z.string(),
				}),
			}),
		}),
		prompt: z.string(),
	})
	.transform((o) => ({
		title: o.meta.activity.desc,
		jumpUrl: o.meta.activity.jumpUrl.pcJumpUrl,
		img: o.meta.activity.preview,
		icon: o.meta.activity.tagIcon,
		name: o.meta.activity.tag,
	}))
const json = JSON.parse(seg.data)
const parsedData = feed.safeParse(json)
const success = parsedData.success
const data = parsedData.data!
if (!success) {
	logger.error(parsedData.error, 'Card Parse Error')
}
</script>
