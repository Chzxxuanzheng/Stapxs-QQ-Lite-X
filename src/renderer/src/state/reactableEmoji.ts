import {
	AdapterName,
	EmojiData,
} from '@root/src/renderer/src/function/adapter/interface'
import { useRecentStorage } from '@root/src/renderer/src/function/composable/useRecentStorage'
import { Emoji } from '@root/src/renderer/src/function/model/emoji'
import useRuntimeData from '@root/src/renderer/src/state/runtimeData'
import { defineStore } from 'pinia'
import { computed, shallowReactive, shallowRef, watchEffect } from 'vue'

const useReactableEmojiStore = defineStore('reactable-emoji', () => {
	const allEmojis = shallowReactive(new Map<string, Emoji>())
	const emojiMaps = shallowReactive(new Map<string, Emoji[]>())

	const state = shallowRef<'loading' | 'ok' | 'fail' | 'no-support'>(
		'no-support',
	)

	const storeId = 'recent-reactable-emoji'

	const runtimeData = useRuntimeData()

	const recentStorage = useRecentStorage(
		computed(() => {
			if (!runtimeData.nowAdapter) return `__no_adapter__:${storeId}`
			return `${runtimeData.nowAdapter.name}:${storeId}`
		}),
	)

	const recentList = computed(() => {
		const result: Emoji[] = []
		for (const id of recentStorage.idList) {
			const face = allEmojis.get(id)
			if (face) result.push(face)
		}
		return result
	})

	function reset(data: Map<string, EmojiData[]> | undefined) {
		allEmojis.clear()
		emojiMaps.clear()
		if (data === undefined) return
		for (const name of data.keys()) {
			const facesData = data.get(name)!
			const faces: Emoji[] = []
			for (const faceData of facesData) {
				const face = new Emoji(faceData)
				allEmojis.set(face.id, face)
				faces.push(face)
			}
			emojiMaps.set(name, faces)
		}
	}

	function recordRecent(emoji: Emoji) {
		recentStorage.record(emoji.id)
	}

	let reloadAdapterName: AdapterName | undefined

	async function reload(): Promise<boolean> {
		if (reloadAdapterName === runtimeData.nowAdapter?.name) return false

		state.value = 'loading'
		reloadAdapterName = runtimeData.nowAdapter?.name
		const currentAdapterName = runtimeData.nowAdapter?.name

		const result = await loadFace()

		if (currentAdapterName !== runtimeData.nowAdapter?.name) return false
		reloadAdapterName = undefined

		if (typeof result === 'string') {
			state.value = result
			return false
		} else {
			state.value = 'ok'
			reset(result)
			return true
		}
	}

	async function loadFace(): Promise<
		'fail' | 'no-support' | Map<string, EmojiData[]>
	> {
		if (!runtimeData.nowAdapter?.getReactableEmoji) return 'no-support'

		if (runtimeData.connectionStatus !== 'connected') return 'fail'

		const data = await runtimeData.nowAdapter.getReactableEmoji()
		if (!data) return 'fail'
		return data
	}

	function get(id: string): Emoji | undefined {
		return allEmojis.get(id)
	}

	const length = computed(() => {
		if (state.value !== 'ok') return 0
		return allEmojis.size
	})

	const flatten = computed(() => {
		const result: Emoji[] = []
		const hasSet = new Set<Emoji>()
		for (const emoji of recentList.value) {
			hasSet.add(emoji)
			result.push(emoji)
		}

		for (const emojiList of emojiMaps.values()) {
			for (const emoji of emojiList) {
				if (hasSet.has(emoji)) continue
				hasSet.add(emoji)
				result.push(emoji)
			}
		}

		return result
	})

	watchEffect(reload)

	return {
		emojiMaps: computed(() => emojiMaps),
		length,
		state: computed(() => state.value),
		recent: recentList,
		recordRecent,
		reload,
		get,
		shortcut: {
			needMore: computed(() => flatten.value.length > 10),
			list: computed(() => {
				if (flatten.value.length <= 10) return flatten.value
				return flatten.value.slice(0, 9)
			}),
		},
	}
})

export default useReactableEmojiStore
