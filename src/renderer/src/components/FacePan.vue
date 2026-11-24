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
					<template v-if="recentEmoji.idList.length > 0">
						<div class="title">
							<span>{{ $t('最近使用') }}</span>
						</div>
						<div class="emoji">
							<span v-for="id in recentEmoji.idList" :key="id">
								<EmojiFace
									:emoji="Emoji.get(+id)"
									@click="addBaseFace(id)"
								/>
							</span>
						</div>
					</template>
					<div class="title">
						<span>{{ $t('超级表情') }}</span>
					</div>
					<div class="emoji">
						<span v-for="id in Emoji.superList" :key="id">
							<EmojiFace
								:emoji="Emoji.get(id)"
								@click="addBaseFace(id.toString())"
							/>
						</span>
					</div>
					<div class="title">
						<span>{{ $t('小黄脸表情') }}</span>
					</div>
					<div class="emoji">
						<span v-for="id in Emoji.normalList" :key="id">
							<EmojiFace
								:emoji="Emoji.get(id)"
								@click="addBaseFace(id.toString())"
							/>
						</span>
					</div>
					<div class="title">
						<span>{{ $t('emoji 表情') }}</span>
					</div>
					<div class="emoji">
						<span v-for="id in Emoji.emojiList" :key="id">
							<EmojiFace
								:emoji="Emoji.get(id)"
								@click="addBaseFace(id.toString())"
							/>
						</span>
					</div>
				</div>
			</div>
			<div icon="fa-solid fa-heart">
				<div class="system-face-bar sticker-bar">
					<template v-if="stickerStore.state === 'no-support'">
						<div class="ss-card">
							<font-awesome-icon :icon="['fas', 'face-dizzy']" />
							<span>{{ $t('当前适配器不支持漫游表情') }}</span>
						</div>
					</template>
					<template v-else-if="stickerStore.state === 'fail'">
						<div class="ss-card">
							<font-awesome-icon :icon="['fas', 'face-dizzy']" />
							<span>{{ $t('加载漫游表情失败') }}</span>
						</div>
					</template>
					<template v-else-if="stickerStore.state === 'loading'">
						<div class="ss-card">
							<font-awesome-icon
								:icon="['fas', 'spinner']"
								spin
							/>
							<span>{{ $t('正在加载漫游表情') }}</span>
						</div>
					</template>
					<template
						v-else-if="
							stickerStore.stickerList &&
							stickerStore.stickerList.length > 0
						"
					>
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
						<div class="title">
							<span>{{ $t('收藏的表情') }}</span>
							<font-awesome-icon
								:icon="['fas', 'fa-rotate-right']"
								@click="stickerStore.reload"
							/>
						</div>
						<div class="sticker">
							<StickerPreviewComp
								v-for="sticker in stickerStore.stickerList"
								:key="sticker.id"
								:sticker="sticker"
								@click="addSticker(sticker)"
							/>
						</div>
					</template>
					<template v-else>
						<div
							v-show="
								stickerStore.stickerList &&
								stickerStore.stickerList.length <= 0
							"
							class="ss-card"
						>
							<font-awesome-icon :icon="['fas', 'face-dizzy']" />
							<span>{{ $t('一无所有') }}</span>
						</div>
					</template>
				</div>
			</div>
		</Tab>
	</div>
</template>

<script setup lang="ts">
import Emoji from '@renderer/function/model/emoji'
import { FaceSeg, ImgSeg, Seg, TextSeg } from '@renderer/function/model/segs'
import Tab from '@renderer/components/Tab.vue'
import EmojiFace from '@renderer/components/EmojiFace.vue'

import useRuntimeData from '@renderer/state/runtimeData'
import useStickerStore from '@root/src/renderer/src/state/sticker'
import { Sticker } from '@root/src/renderer/src/function/model/sticker'
import StickerPreviewComp from '@root/src/renderer/src/components/StickerPreviewComp.vue'
import { useRecentStorage } from '@root/src/renderer/src/function/composable/useRecentStorage'

const emit = defineEmits<{
	sendMsg: []
}>()

const runtimeData = useRuntimeData()

const stickerStore = useStickerStore()

const recentEmoji = useRecentStorage('recent-emojis-id')

function addSpecialSeg(seg: Seg) {
	runtimeData.nowChat?.inputMsg.addSq(seg)
}
function addBaseFace(id: string) {
	// 记录最近使用的表情
	recentEmoji.record(id)
	if (+id < 5000) addSpecialSeg(new FaceSeg(id))
	else addSpecialSeg(TextSeg.create(Emoji.get(+id)!.value))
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
