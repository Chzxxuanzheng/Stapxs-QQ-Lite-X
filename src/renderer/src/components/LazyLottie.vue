<template>
	<div ref="lottieContainer" class="lazy-lottie">
		<Lottie
			ref="lottieRef"
			:animation-link="animationLink"
			:title="title"
			:auto-play="false"
			@on-animation-loaded="onAnimationLoaded"
		/>
	</div>
</template>

<script setup lang="ts">
import { logger } from '@renderer/function/base'
import {
	useTemplateRef,
	onMounted,
	onUnmounted,
	shallowRef,
	watchEffect,
} from 'vue'
import { Vue3Lottie as Lottie } from 'vue3-lottie'

defineProps<{
	animationLink: string
	title?: string
}>()

const emit = defineEmits<{
	loaded: [size: { width: number; height: number }]
}>()

const shouldPlay = shallowRef(false) // 播放意图，唯一真相
const isReady = shallowRef(false) // 动画数据是否就绪

const lottieContainer = useTemplateRef('lottieContainer')
const lottieRef = useTemplateRef('lottieRef')
let observer: IntersectionObserver | null = null

/**
 * 动画渲染完成，回报原始画布尺寸
 * PS: lottie-web 渲染时会把 JSON 里的画布尺寸写进 SVG 的 viewBox，
 *     所以这里直接读 viewBox 即可，不需要额外请求动画 JSON。
 */
function onAnimationLoaded() {
	const svg = lottieContainer.value?.querySelector('svg')
	const viewBox = svg
		?.getAttribute('viewBox')
		?.trim()
		.split(/[\s,]+/)
	// viewBox 形如 "0 0 w h"，后两项才是画布尺寸
	const width = Number(viewBox?.[2]) || 0
	const height = Number(viewBox?.[3]) || 0
	emit('loaded', { width, height })
	computeShouldPlay()
	isReady.value = true
}

function computeShouldPlay(): boolean {
	const el = lottieContainer.value
	if (!el) return false
	const rect = el.getBoundingClientRect()
	if (rect.width === 0 || rect.height === 0) return false // 未布局/被隐藏

	const vw = window.innerWidth
	const vh = window.innerHeight
	const interW = Math.max(
		0,
		Math.min(rect.right, vw) - Math.max(rect.left, 0),
	)
	const interH = Math.max(
		0,
		Math.min(rect.bottom, vh) - Math.max(rect.top, 0),
	)
	if (interW <= 0 || interH <= 0) return false

	const interArea = interW * interH
	const elementRatio = interArea / (rect.width * rect.height) // 元素自身可见比例
	const viewportRatio = interArea / (vw * vh) // 占视口比例
	return elementRatio >= 0.1 || viewportRatio >= 0.1
}

onMounted(() => {
	if (!lottieContainer.value) return

	observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) {
					shouldPlay.value = entry.intersectionRatio >= 0.1
					// 至少 50% 可见才渲染和播放
					shouldPlay.value = true
				}
			}
		},
		{
			rootMargin: '50px',
			threshold: [0.1, 0.5, 0.9],
		},
	)

	observer.observe(lottieContainer.value)

	lottieRef.value?.setSubFrame(false)
})

onUnmounted(() => {
	shouldPlay.value = false
	if (observer && lottieContainer.value) {
		observer.unobserve(lottieContainer.value)
		observer.disconnect()
		observer = null
	}
})

watchEffect(() => {
	if (!shouldPlay.value) return
	if (!isReady.value || !lottieRef.value) return
	try {
		lottieRef.value.play?.()
	} catch (e) {
		logger.error(e as Error, 'Lottie播放错误')
	}
})
</script>

<style scoped>
.lazy-lottie {
	display: inline-block;
	min-height: 100px;
	min-width: 100px;
}
</style>
