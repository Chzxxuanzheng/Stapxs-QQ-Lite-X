import {
	AdapterName,
	StickerData,
} from '@root/src/renderer/src/function/adapter/interface'
import { useRecentStorage } from '@root/src/renderer/src/function/composable/useRecentStorage'
import { Sticker } from '@root/src/renderer/src/function/model/sticker'
import useRuntimeData from '@root/src/renderer/src/state/runtimeData'
import { defineStore } from 'pinia'
import { computed, shallowReactive, shallowRef, watchEffect } from 'vue'

const useStickerStore = defineStore('sticker', () => {
	const allStickers = shallowReactive(new Map<string, Sticker>())
	const stickerMaps = shallowReactive(new Map<string, Sticker[]>())

	const state = shallowRef<'loading' | 'ok' | 'fail' | 'no-support'>(
		'no-support',
	)

	const storeId = 'recent-sticker-id'

	const runtimeData = useRuntimeData()

	const recentStorage = useRecentStorage(
		computed(() => {
			if (!runtimeData.nowAdapter) return `__no_adapter__:${storeId}`
			return `${runtimeData.nowAdapter.name}:${storeId}`
		}),
	)

	const recentList = computed(() => {
		const result: Sticker[] = []
		for (const id of recentStorage.idList) {
			const sticker = allStickers.get(id)
			if (sticker) result.push(sticker)
		}
		return result
	})

	function reset(data: Map<string, StickerData[]> | undefined) {
		allStickers.clear()
		stickerMaps.clear()
		if (data === undefined) return
		for (const name of data.keys()) {
			const stickersData = data.get(name)!
			const stickers: Sticker[] = []
			for (const stickerData of stickersData) {
				const sticker = new Sticker(stickerData)
				allStickers.set(sticker.id, sticker)
				stickers.push(sticker)
			}
			stickerMaps.set(name, stickers)
		}
	}

	function recordRecent(sticker: Sticker) {
		recentStorage.record(sticker.id)
	}

	let reloadAdapterName: AdapterName | undefined

	async function reload(): Promise<boolean> {
		if (reloadAdapterName === runtimeData.nowAdapter?.name) return false

		state.value = 'loading'
		reloadAdapterName = runtimeData.nowAdapter?.name
		const currentAdapterName = runtimeData.nowAdapter?.name

		const result = await loadSticker()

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

	async function loadSticker(): Promise<
		'fail' | 'no-support' | Map<string, StickerData[]>
	> {
		if (!runtimeData.nowAdapter?.getSticker) return 'no-support'

		if (runtimeData.connectionStatus !== 'connected') return 'fail'

		const data = await runtimeData.nowAdapter.getSticker()
		if (!data) return 'fail'
		return data
	}

	watchEffect(reload)

	return {
		stickerMap: computed(() => stickerMaps),
		length: computed(() => {
			if (state.value !== 'ok') return 0
			return allStickers.size
		}),
		state: computed(() => state.value),
		recent: recentList,
		recordRecent,
		reload,
	}
})

export default useStickerStore
