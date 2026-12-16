<!--
 * @FileDescription: 卡片消息消息组件
 * @Author: Stapxs
 * @Date: 2023/05/23
 *        2026/02/13
 * @Version: 1.0 - 初始版本
 *           2.0 - 重构为单独组件
-->

<template>
	<template v-if="comp">
		<component :is="comp" :seg="seg" />
	</template>
	<span v-else class="msg-unknown">{{
		'( ' + $t('不支持的卡片类型') + ': ' + seg.id + ' )'
	}}</span>
</template>

<script setup lang="ts">
import { JsonSeg } from '@renderer/function/model/segs'
import type { Component } from 'vue'

const comps = import.meta.glob('./jsonComp/*.vue', {
	eager: true,
	import: 'default',
})

const { seg } = defineProps<{
	seg: JsonSeg
}>()

let comp: undefined | Component

for (const path in comps) {
	const id =
		'com.tencent.' +
		path.replace('./jsonComp/', '').replace('.vue', '').toLowerCase()
	if (id === seg.id) {
		comp = comps[path]!
		break
	}
}
</script>
