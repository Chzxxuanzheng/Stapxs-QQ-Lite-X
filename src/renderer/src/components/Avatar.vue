<script setup lang="ts">
import { Resource } from '@root/src/renderer/src/function/adapter/interface'
import win from '@root/src/renderer/src/runtime/win'
import { computed, shallowRef, watchEffect } from 'vue'

const { resource, id } = defineProps<{
	resource?: Resource
	id?: string
}>()

/** FNV-1a 32 位哈希 */
function hash32(s: string): number {
	let h = 2166136261 >>> 0
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i)
		h = Math.imul(h, 16777619) // 乘法必须用 Math.imul，否则精度丢失
	}
	return h >>> 0
}

function randomAngle(): number {
	// 无种子时退化为真随机
	const h = id ? hash32(id) : (Math.random() * 2 ** 32) >>> 0
	return (h / 2 ** 32) * 360 // [0, 360)
}

const color = randomAngle()

const svgColor = computed(() => {
	if (win.darkMode) return `hsl(${color}deg, 50%, 35%)`
	return `hsl(${color}deg, 50%, 90%)`
})

/**
 * 资源就绪后可直接使用的地址
 */
const sourceUrl = shallowRef('')

/**
 * 解析资源地址，资源未就绪时先触发加载
 * @returns 可用的资源地址，失败返回 undefined
 */
async function resolveUrl(res: Resource): Promise<string | undefined> {
	if (res.state !== 'ok') {
		try {
			await res.loading()
		} catch {
			return undefined
		}
	}
	if (res.state !== 'ok') return undefined
	return res.url
}

let loadedResource: Resource | undefined

async function reloadUrl() {
	if (!resource) return
	loadedResource = resource
	const url = await resolveUrl(loadedResource)
	if (resource !== loadedResource) return
	if (url) sourceUrl.value = url
}

watchEffect(reloadUrl)

const transitionName = shallowRef('none')
setTimeout(() => (transitionName.value = 'fade-out-in'), 500)
</script>

<template>
	<Transition :name="transitionName" mode="out-in" type="transition">
		<font-awesome-icon
			class="avatar"
			v-if="!sourceUrl"
			:icon="['fas', 'user']"
			:style="{ '--background-color': svgColor }"
		/>
		<img v-else :src="sourceUrl" alt="" class="avatar" />
	</Transition>
</template>
