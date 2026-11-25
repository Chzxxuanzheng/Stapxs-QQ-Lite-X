<!--
 * @FileDescription: 表情面板模板
 * @Author: Stapxs
 * @Date: missing
 * @Version: 1.0
-->

<template>
	<div class="ss-card face-pan">
		<Tab>
			<div icon="fa-solid fa-face-laugh-squint">
				<div class="system-face-bar emoji-bar">
					<div
						v-if="emojiStore.state === 'no-support'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('当前适配器不支持漫游表情') }}</span>
					</div>
					<div
						v-else-if="emojiStore.state === 'fail'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('加载漫游表情失败') }}</span>
					</div>
					<div
						v-else-if="emojiStore.state === 'loading'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'spinner']" spin />
						<span>{{ $t('正在加载漫游表情') }}</span>
					</div>
					<div v-else-if="emojiStore.length === 0" class="ss-card">
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('一无所有') }}</span>
					</div>
					<template v-else>
						<template v-if="emojiStore.recent.length > 0">
							<div class="title">
								<span>{{ $t('最近使用') }}</span>
							</div>
							<div class="emoji">
								<span
									v-for="emoji in emojiStore.recent"
									:key="emoji.id"
									@click="addEmoji(emoji)"
								>
									<EmojiFace :emoji="emoji" />
								</span>
							</div>
						</template>
						<template
							v-for="[
								name,
								emojis,
							] in emojiStore.faceMap.entries()"
						>
							<div class="title">
								<span>{{ name }}</span>
								<font-awesome-icon
									:icon="['fas', 'fa-rotate-right']"
									@click="emojiStore.reload"
								/>
							</div>
							<div class="emoji">
								<span
									v-for="emoji in emojis"
									:key="emoji.id"
									@click="addEmoji(emoji)"
								>
									<EmojiFace :emoji="emoji" />
								</span>
							</div>
						</template>
					</template>
				</div>
			</div>
			<div icon="fa-solid fa-heart">
				<div class="system-face-bar sticker-bar">
					<div
						v-if="stickerStore.state === 'no-support'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('当前适配器不支持漫游表情') }}</span>
					</div>
					<div
						v-else-if="stickerStore.state === 'fail'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('加载漫游表情失败') }}</span>
					</div>
					<div
						v-else-if="stickerStore.state === 'loading'"
						class="ss-card"
					>
						<font-awesome-icon :icon="['fas', 'spinner']" spin />
						<span>{{ $t('正在加载漫游表情') }}</span>
					</div>
					<div v-else-if="stickerStore.length === 0" class="ss-card">
						<font-awesome-icon :icon="['fas', 'face-dizzy']" />
						<span>{{ $t('一无所有') }}</span>
					</div>
					<template v-else>
						<template v-if="stickerStore.recent.length > 0">
							<div class="title">
								<span>{{ $t('最近使用') }}</span>
							</div>
							<div class="sticker">
								<StickerPreviewComp
									v-for="sticker in stickerStore.recent"
									:key="sticker.id"
									:sticker="sticker"
									@click="addSticker(sticker)"
								/>
							</div>
						</template>
						<template
							v-for="[
								name,
								stickers,
							] in stickerStore.stickerMap.entries()"
						>
							<div class="title">
								<span>{{ name }}</span>
								<font-awesome-icon
									:icon="['fas', 'fa-rotate-right']"
									@click="stickerStore.reload"
								/>
							</div>
							<div class="sticker">
								<StickerPreviewComp
									v-for="sticker in stickers"
									:key="sticker.id"
									:sticker="sticker"
									@click="addSticker(sticker)"
								/>
							</div>
						</template>
					</template>
				</div>
			</div>
		</Tab>
	</div>
</template>

<script setup lang="ts">
import { EmojiSeg, ImgSeg, Seg } from '@renderer/function/model/segs'
import Tab from '@renderer/components/Tab.vue'
import EmojiFace from '@renderer/components/EmojiFace.vue'

import useRuntimeData from '@renderer/state/runtimeData'
import useStickerStore from '@root/src/renderer/src/state/sticker'
import { Sticker } from '@root/src/renderer/src/function/model/sticker'
import StickerPreviewComp from '@root/src/renderer/src/components/StickerPreviewComp.vue'
import useEmojiStore from '@root/src/renderer/src/state/emoji'
import { Emoji } from '@root/src/renderer/src/function/model/emoji'

const emit = defineEmits<{
	sendMsg: []
}>()

const runtimeData = useRuntimeData()

const emojiStore = useEmojiStore()
const stickerStore = useStickerStore()

function addSpecialSeg(seg: Seg) {
	runtimeData.nowChat?.inputMsg.addSq(seg)
}
function addEmoji(emoji: Emoji) {
	// 记录最近使用的表情
	emojiStore.recordRecent(emoji)
	addSpecialSeg(
		new EmojiSeg({
			type: 'emoji',
			face: emoji.serialize(),
		}),
	)
}
function addSticker(sticker: Sticker) {
	// 记录最近使用的表情
	stickerStore.recordRecent(sticker)
	addSpecialSeg(
		new ImgSeg({
			type: 'image',
			resource: sticker.resource.serialize(),
			isFace: true,
			summary: sticker.name,
		}),
	)
	// 直接发送表情
	if (runtimeData.sysConfig.send_face) {
		emit('sendMsg')
	}
}
</script>
