<script setup lang="ts">
import EmojiFace from '@root/src/renderer/src/components/EmojiFace.vue'
import { Msg } from '@root/src/renderer/src/function/model/msg'
import useReactableEmojiStore from '@root/src/renderer/src/state/reactableEmoji'

const { msg } = defineProps<{
	msg: Msg
}>()

const store = useReactableEmojiStore()
</script>

<template>
	<div class="react-emoji-menu">
		<div id="anchor" />
		<div class="react-emoji-menu-content">
			<div v-if="store.state === 'no-support'" class="ss-card">
				<font-awesome-icon :icon="['fas', 'face-dizzy']" />
				<span>{{ $t('当前适配器不支持') }}</span>
			</div>
			<div v-else-if="store.state === 'fail'" class="ss-card">
				<font-awesome-icon :icon="['fas', 'face-dizzy']" />
				<span>{{ $t('加载回复失败') }}</span>
			</div>
			<div v-else-if="store.state === 'loading'" class="ss-card">
				<font-awesome-icon :icon="['fas', 'spinner']" spin />
				<span>{{ $t('正在加载回复表情') }}</span>
			</div>
			<div v-else-if="store.length === 0" class="ss-card">
				<font-awesome-icon :icon="['fas', 'face-dizzy']" />
				<span>{{ $t('一无所有') }}</span>
			</div>
			<template v-else>
				<template v-if="store.recent.length > 0">
					<div class="title">
						<span>{{ $t('最近使用') }}</span>
					</div>
					<div class="emoji">
						<span
							v-for="emoji in store.recent"
							:key="emoji.id"
							@click="msg.toggleReactEmoji(emoji)"
						>
							<EmojiFace :emoji="emoji" />
						</span>
					</div>
				</template>
				<template v-for="[name, emojis] in store.emojiMaps.entries()">
					<div class="title">
						<span>{{ name }}</span>
						<font-awesome-icon
							:icon="['fas', 'fa-rotate-right']"
							@click="store.reload"
						/>
					</div>
					<div class="emoji">
						<span
							v-for="emoji in emojis"
							:key="emoji.id"
							@click="msg.toggleReactEmoji(emoji)"
						>
							<EmojiFace :emoji="emoji" />
						</span>
					</div>
				</template>
			</template>
		</div>
	</div>
</template>
