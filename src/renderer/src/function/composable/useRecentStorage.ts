import { useLocalStorage } from '@root/src/renderer/src/function/composable/useLocalStorage'
import useRuntimeData from '@root/src/renderer/src/state/runtimeData'
// oxlint-disable-next-line no-restricted-imports
import { computed, MaybeRefOrGetter, reactive } from 'vue'

/**
 * 最近使用情况缓存
 */
export function useRecentStorage(sortId: MaybeRefOrGetter<string>) {
	const recordList = useLocalStorage<string[]>(sortId, [])

	const runtimeData = useRuntimeData()

	const idList = computed(() => {
		if (runtimeData.sysConfig.record_recent_emoji === 'none') {
			return []
		} else if (runtimeData.sysConfig.record_recent_emoji === 'order') {
			return recordList.value.slice(0, 30)
		} else {
			const timesMap = new Map<string, number>()
			for (const id of recordList.value) {
				timesMap.set(id, (timesMap.get(id) || 0) + 1)
			}
			return Array.from(timesMap.entries())
				.sort((a, b) => b[1] - a[1])
				.map((entry) => entry[0])
				.slice(0, 30)
		}
	})

	function record(id: string) {
		if (runtimeData.sysConfig.record_recent_emoji === 'none') return
		let limit: number
		switch (runtimeData.sysConfig.record_recent_emoji) {
			case 'order':
				limit = 30
				break
			case '100times':
				limit = 100
				break
			case '500times':
				limit = 500
				break
		}
		const list = recordList.value
		if (runtimeData.sysConfig.record_recent_emoji === 'order') {
			const index = list.indexOf(id)
			if (index !== -1) {
				list.splice(index, 1)
			}
		}
		list.unshift(id)
		if (list.length > limit) {
			list.pop()
		}
		recordList.value = list
	}

	return reactive({ idList, record })
}
