<!--
 * @FileDescription: 重要消息面板
 * @Author: Mr.Lee
 * @Date: 2025/09/28
 * @Version: 1.0
-->
<template>
	<div class="ss-card jin-pan">
		<div>
			<font-awesome-icon :icon="['fas', 'message']" />
			<span>{{ $t('重要消息') }}</span>
			<font-awesome-icon
				class="reload"
				:icon="['fas', 'rotate-right']"
				@click="session.loadImportantMsgs(false)"
			/>
			<font-awesome-icon
				class="close"
				:icon="['fas', 'xmark']"
				@click="emit('close')"
			/>
		</div>
		<div class="jin-pan-body">
			<template v-if="!session.importantMsgLoaded">
				<div class="jin-pan-load">
					<font-awesome-icon :icon="['fas', 'spinner']" />
				</div>
			</template>
			<template v-else-if="session.importantMsgs.length === 0">
				<div class="jin-pan-nomsg">
					<font-awesome-icon :icon="['fas', 'face-smile']" />
					<span>{{ $t('空空如也') }}</span>
				</div>
			</template>
			<template v-else>
				<button
					v-for="(msgInfo, index) in session.importantMsgs"
					:key="index"
					@click.stop="jumpImportantMsg(msgInfo.msg.message_id)"
				>
					<header>
						<Avatar
							:resource="msgInfo.msg.sender.avatar"
							:id="msgInfo.msg.sender.name"
						/>
						<span class="sender-info">
							<button v-user-tooltip="msgInfo.msg.sender">
								{{ msgInfo.msg.sender.name }}
							</button>
							<span>
								{{ msgInfo.msg.time?.format() }}
								{{ $t('发送') }}
							</span>
						</span>
						<span
							class="operator-info"
							v-if="msgInfo.operator || msgInfo.operatorTime"
						>
							<template v-if="msgInfo.operator">
								{{
									$t('由 {name}', {
										name: msgInfo.operator?.name,
									})
								}}
							</template>
							<template v-if="msgInfo.operatorTime">
								{{
									$t('于 {time}', {
										time: msgInfo.operatorTime.format(),
									})
								}}
							</template>
							<template>
								{{ $t(' 设置') }}
							</template>
						</span>
					</header>
					<div class="context">
						<Segs :segs="msgInfo.msg.message" />
					</div>
				</button>
			</template>
		</div>
	</div>
</template>

<script setup lang="ts">
import { GroupSession } from '@renderer/function/model/session'
import { watchEffect } from 'vue'
import Segs from '@root/src/renderer/src/components/msg-component/Segs.vue'
import { vUserTooltip } from '@root/src/renderer/src/function/tooltip'
import { popInfo } from '@root/src/renderer/src/function/base'
import { scrollToMsg } from '@root/src/renderer/src/function/utils/appUtil'
import Avatar from '@root/src/renderer/src/components/Avatar.vue'

const { session } = defineProps<{
	session: GroupSession
}>()
const emit = defineEmits<{
	close: []
}>()

watchEffect(() => {
	if (!session.importantMsgLoaded) session.loadImportantMsgs()
})

function jumpImportantMsg(msgId?: string) {
	if (!msgId) return popInfo.info('定位重要消息失败')
	const msg = session.getMsgById(msgId)
	if (!msg) return popInfo.info('定位重要消息失败')
	scrollToMsg(msg, true)
}
</script>
