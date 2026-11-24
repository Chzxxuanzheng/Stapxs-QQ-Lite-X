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
	const stickers = shallowReactive(new Map<string, Sticker>())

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
			const sticker = stickers.get(id)
			if (sticker) result.push(sticker)
		}
		return result
	})

	function reset(data: StickerData[] | undefined) {
		stickers.clear()
		if (data === undefined) return
		for (const stickerData of data) {
			stickers.set(stickerData.id, new Sticker(stickerData))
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
		'fail' | 'no-support' | StickerData[]
	> {
		if (!runtimeData.nowAdapter?.getCustomSticker) return 'no-support'

		if (runtimeData.connectionStatus !== 'connected') return 'fail'

		const data = await runtimeData.nowAdapter.getCustomSticker()
		if (!data) return 'fail'
		return data
	}

	watchEffect(reload)

	return {
		stickerList: computed(() => stickers.values().toArray()),
		state: computed(() => state.value),
		recent: recentList,
		recordRecent,
		reload,
	}
})

export default useStickerStore
