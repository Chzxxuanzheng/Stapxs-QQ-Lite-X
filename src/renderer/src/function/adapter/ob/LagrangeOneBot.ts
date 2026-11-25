import { Msg } from '@renderer/function/model/msg'
import type { Emoji } from '@renderer/function/model/emoji'
import { ForwardSeg, ImgSeg, FileSeg } from '@renderer/function/model/segs'
import {
	GroupSession,
	Session,
	UserSession,
} from '@renderer/function/model/session'
import { Member } from '@renderer/function/model/user'
import useRuntimeData from '@renderer/state/runtimeData'
import { ShallowRef } from 'vue'
import type {
	AdapterInterface,
	AdapterName,
	FriendData,
	UserData,
	GroupAnnouncementData,
	ImportantMsgData,
	MsgData,
	FilesData,
	SegData,
	ImgSegData,
	FileSegData,
	PokeEventData,
	LeaveEventData,
	ImplInfo,
	StickerData,
} from '@renderer/function/adapter/interface'
import { OneBotAdapter, api } from '@renderer/function/adapter/ob/adapter'
import type {
	LgrObGetVersionInfo,
	ObGetVersionInfo,
	LgrObGetFriendList,
	LgrObGetStongerInfo as LgrObGetStrangerInfo,
	LgrObGetGroupNotices,
	LgrObGetEssenceMsg,
	LgrObGetCustomFace,
	LgrObGetMsg,
	ObMsg,
	ObSendMsg,
	LgrObGetHistoryMsg,
	LgrObGetGroupFileRoot as LgrObGetGroupFile,
	LgrObGetFileUrl,
	ObForwardNodeSeg,
	LgrObImgSeg,
	LgrObMfaceSeg,
	LgrObFileSeg,
	LgrObPokeEvent,
	ObGroupDecreaseEvent,
	ObPrivateSender,
	ObGroupSender,
	ObTextSeg,
	ObFaceSeg,
} from '@renderer/function/adapter/ob/type'
import { ObConnector, getGender } from '@renderer/function/adapter/ob/utils'
import { Gender } from '@renderer/function/adapter/enmu'
import ResourceManager from '@renderer/function/model/resource'
import { createGroupFileResourceData } from '@renderer/function/adapter/ob/resource'
import z from 'zod'

const mfaceExtraSchema = z.object({
	type: z.literal('mface'),
})

export default class LagrangeOneBot
	extends OneBotAdapter
	implements AdapterInterface
{
	override name = 'Lagrange OneBot' as AdapterName
	override version = '0.0.1'
	declare botInfo: ShallowRef<LgrObGetVersionInfo | undefined>
	constructor(connector: ObConnector, botInfo?: ObGetVersionInfo) {
		super()
		this.bindConnector(connector)
		this.botInfo.value = botInfo as LgrObGetVersionInfo
		connector.setOnMessageHook(this.onmessage.bind(this))
	}

	protected override init(): void {
		super.init()
		this.segParsers['markdown'] = this.markdownParser.bind(this)
		this.segParsers['mface'] = this.mfaceParser.bind(this)
		this.segParsers['file'] = this.fileParser.bind(this)

		this.segSerializer['file'] = this.fileSerializer.bind(this)
	}

	//#region == API ===============================================
	//#region == 获取信息 ======================
	@api
	override async getFriendList(
		useCache: boolean = true,
	): Promise<FriendData[]> {
		if (useCache && this.friendListCache) return this.friendListCache

		const friendData = new Map<number, FriendData>()
		// 加载好友列表
		const data: LgrObGetFriendList = await this.connector.send(
			'get_friend_list',
			{},
		)

		for (const item of data.data) {
			if (friendData.has(item.user_id)) continue
			friendData.set(item.user_id, {
				id: item.user_id.toString(),
				avatar: this.getUserAvatar(item.user_id),
				nickname: item.nickname,
				remark: item.remark === '' ? undefined : item.remark,
				regTime: 0,
				bot: this.isRobot(item.user_id),
				age: 0,
				sex: Gender.Unknown,
				class: {
					id: item.group.group_id.toString(),
					name: item.group.group_name,
				},
			})
		}

		this.friendListCache = Array.from(friendData.values())

		return this.friendListCache
	}

	@api
	override async getUserInfo(
		userId: string,
		useCache: boolean = true,
	): Promise<UserData> {
		const userIdNum = Number(userId)
		// 获取用户信息
		const data: LgrObGetStrangerInfo = await this.connector.send(
			'get_stranger_info',
			{
				user_id: userIdNum,
				no_cache: !useCache,
			},
		)
		const user = data.data
		if (!this.friendListCache) await this.getFriendList()
		const baseInfo = this.friendListCache?.find((f) => f.id === userId)
		const out = this.buildUnknownUser(user.user_id, user.nickname)
		out.avatar = user.avatar
			? ResourceManager.createData(user.avatar)
			: out.avatar
		out.remark = baseInfo?.remark
		out.longNick = user.sign === '' ? undefined : user.sign
		out.regTime = user.RegisterTime
		out.age = user.age
		out.sex = getGender(user.sex)
		return out
	}
	/**
	 * 获取群公告信息
	 * @param group
	 */
	@api
	async getGroupAnnouncement(
		group: GroupSession,
	): Promise<GroupAnnouncementData[]> {
		// 获取群公告信息
		const data: LgrObGetGroupNotices = await this.connector.send(
			'_get_group_notice',
			{ group_id: group.id },
		)

		const out = await Promise.all(
			data.data.map(async (item) => ({
				content: item.message.text,
				img: `https://p.qlogo.cn/gdynamic/${item.message.images.at(0)?.id}/0/`,
				time: item.publish_time,
				sender: await this.getMemberFromGroup(
					item.sender_id,
					Number(group.id),
				),
			})),
		)
		return out
	}

	/**
	 * 获取群重要消息
	 * @param group
	 */
	@api
	async getImportantMsg(group: GroupSession): Promise<ImportantMsgData[]> {
		const data: LgrObGetEssenceMsg = await this.connector.send(
			'get_essence_msg_list',
			{ group_id: group.id },
		)

		const out: Promise<ImportantMsgData | undefined>[] = []
		for (const item of data.data) {
			out.push(
				(async () => {
					const msg = await this.getMsg(
						group,
						String(item.message_id),
					)
					if (!msg) return undefined
					return {
						operator: this.buildUnknownUser(
							item.operator_id,
							item.operator_nick,
						),
						operator_time: item.operator_time,
						msg: msg,
					}
				})(),
			)
		}

		return (await Promise.all(out)).filter(
			(item): item is ImportantMsgData => !!item,
		)
	}
	@api
	async getSticker(): Promise<Map<string, StickerData[]> | undefined> {
		const data: LgrObGetCustomFace = await this.connector.send(
			'fetch_custom_face',
			{},
		)

		if (!data?.data) return undefined
		return new Map([
			[
				'收藏的表情',
				data.data
					.filter(
						(url): url is string =>
							typeof url === 'string' && !!url,
					)
					.map((url) => ({
						id: url,
						resource: ResourceManager.createData(url),
						name: '[动画表情]',
					})),
			],
		])
	}
	//#endregion
	//#region == 消息相关 ======================
	@api
	override async getMsg(
		session: Session,
		msgId: string,
	): Promise<MsgData | undefined> {
		const data: LgrObGetMsg = await this.connector.send('get_msg', {
			message_id: msgId,
		})
		if (!data.data) return undefined

		let msgData: ObMsg

		if (session.type === 'group') {
			msgData = {
				group_id: Number(session.id),
				...data.data,
			}
		} else {
			msgData = {
				user_id: Number(session.id),
				...data.data,
			}
		}

		// 解析消息
		return await this.parseMsg(msgData)
	}
	@api
	override async sendMsg(msg: Msg): Promise<string> {
		if (!this.isCustomForward(msg)) return await super.sendMsg(msg)

		// 自定义合并转发
		const message = await this.customForwardSerializer(
			msg.message[0] as ForwardSeg,
		)
		let data: ObSendMsg
		if (msg.session instanceof UserSession) {
			data = await this.connector.send('send_private_forward_msg', {
				user_id: msg.session.id,
				messages: message,
			})
		} else if (msg.session instanceof GroupSession) {
			data = await this.connector.send('send_group_forward_msg', {
				group_id: msg.session.id,
				messages: message,
			})
		} else {
			throw new Error('OneBot 不支持发送临时会话消息')
		}
		if (!data.data.message_id)
			throw new Error('发送消息失败，返回值无message_id')

		return data.data.message_id.toString()
	}

	@api
	async getHistoryMsg(
		session: Session,
		count: number,
		start?: Msg,
	): Promise<MsgData[] | undefined> {
		let type: 'user' | 'group'
		const id = session.id.toString()

		if (session instanceof UserSession) type = 'user'
		else if (session instanceof GroupSession) type = 'group'
		else throw new Error('LgrV1不支持临时会话')

		let data: LgrObGetHistoryMsg

		if (type === 'user') {
			data = await this.connector.send('get_friend_msg_history', {
				user_id: id,
				count: count + 1,
				message_id: start?.message_id,
			})
		} else {
			data = await this.connector.send('get_group_msg_history', {
				group_id: id,
				count: count + 1,
				message_id: start?.message_id,
			})
		}

		if (start) data.data.messages.pop() // 去掉第一条，避免重复

		const out: Promise<MsgData>[] = data.data.messages.map((msg) =>
			this.parseMsg(msg),
		)

		return await Promise.all(out)
	}
	@api
	async sendGroupPoke(
		session: GroupSession,
		target: Member,
	): Promise<true | undefined> {
		await this.connector.send('group_poke', {
			group_id: session.id,
			user_id: target.user_id,
		})
		return true
	}
	@api
	async sendPrivatePoke(session: UserSession): Promise<true | undefined> {
		await this.connector.send('friend_poke', {
			user_id: session.id,
		})
		return true
	}
	@api
	async setReaction(
		msg: Msg,
		emoji: Emoji,
		action: 'append' | 'remove',
	): Promise<true | undefined> {
		const id = this.getFaceIdFromEmoji(emoji)
		if (!id)
			throw new Error(
				`[Lagrange Adapter] 无法解析 QQ 表情 id：${emoji.id}`,
			)

		await this.connector.send('set_group_reaction', {
			group_id: msg.session!.id,
			message_id: msg.message_id,
			code: id.toString(),
			is_add: action === 'append',
		})
		return true
	}
	//#endregion
	//#region == 群聊相关 ======================
	@api
	async setGroupName(group: GroupSession, name: string): Promise<true> {
		await this.connector.send('set_group_name', {
			group_id: group.id,
			group_name: name,
		})
		return true
	}
	@api
	async leaveGroup(group: GroupSession): Promise<true> {
		await this.connector.send('set_group_leave', { group_id: group.id })
		return true
	}
	//#endregion
	//#region == 文件相关 ======================
	@api

	@api
	async getGroupFolderFile(
		group: GroupSession,
		folderId: string,
	): Promise<FilesData | undefined> {
		const data: LgrObGetGroupFile = await this.connector.send(
			'get_group_files_by_folder',
			{
				group_id: Number(group.id),
				folder_id: folderId,
			},
		)
		return await this.parseFileData(data, Number(group.id))
	}

	@api
	async getGroupFileDownloadUrl(
		groupId: number,
		fileId: string,
	): Promise<string | undefined> {
		const data: LgrObGetFileUrl = await this.connector.send(
			'get_group_file_url',
			{
				group_id: groupId,
				file_id: fileId,
			},
		)

		return data.data.url
	}
	//#endregion
	//#endregion
	//#region == 消息相关 ===========================================
	override async parseMsg(data: ObMsg): Promise<MsgData> {
		const msg = await super.parseMsg(data)
		// 过滤掉mface后面尾随的字符串
		const filter: SegData[] = []
		for (let id = 0; id < msg.message.length; id++) {
			const seg = msg.message[id]
			filter.push(seg)
			if (this.getExtra(seg, mfaceExtraSchema)) id++
		}
		msg.message = filter
		return msg
	}
	async customForwardSerializer(
		seg: ForwardSeg,
	): Promise<ObForwardNodeSeg[]> {
		const msgs = seg.content
		const messagesList = await Promise.all(
			msgs.map((msg) => this.serializeMsg(msg)),
		)
		const out: ObForwardNodeSeg[] = []
		for (let i = 0; i < messagesList.length; i++) {
			out.push({
				type: 'node',
				data: {
					nickname: msgs[i].sender.name,
					user_id: msgs[i].sender.user_id.toString(),
					content: messagesList[i],
				},
			})
		}
		return out
	}
	//#region == 反序列化 ===========================
	override async imageParser(data: LgrObImgSeg): Promise<ImgSegData[]> {
		return [
			{
				type: 'image',
				resource: ResourceManager.createData(data.data.url),
				isFace: data.data.subType === 7 || data.data.subType === 1,
				summary: data.data.summary,
			},
		]
	}
	async mfaceParser(data: LgrObMfaceSeg): Promise<[ImgSegData]> {
		return [
			{
				type: 'image',
				resource: ResourceManager.createData(data.data.url),
				isFace: true,
				width: 300,
				height: 300,
				summary: data.data.summary,
				extra: this.createExtra({ type: 'mface' }),
			},
		]
	}
	async fileParser(data: LgrObFileSeg): Promise<FileSegData[]> {
		return [
			{
				type: 'file',
				name: data.data.file_name,
				size: 0,
				resource: ResourceManager.createData(data.data.url),
				file_id: data.data.file_id,
			},
		]
	}
	//#endregion
	//#region == 序列化 =============================
	override async imageSerializer(
		seg: ImgSeg,
	): Promise<LgrObImgSeg | ObFaceSeg> {
		const superFace = this.getSuperFace(seg)
		if (superFace) return superFace
		const url = await this.getUrlFromResource(seg.resource)
		return {
			type: 'image',
			data: {
				url,
				file: url,
				subType: seg.isFace ? 7 : undefined, // 0表示普通图片，7表示表情
				summary: seg.summary,
			},
		}
	}
	async fileSerializer(seg: FileSeg): Promise<LgrObFileSeg> {
		// 反正lgrv1我发不出去文件，就胡乱写吧...
		if (!seg.file_id) throw new Error('文件消息必须有 file_id')
		const url = await this.getUrlFromResource(seg.resource)
		return {
			type: 'file',
			data: {
				file_name: seg.name,
				url,
				file_id: seg.file_id,
				file_hash: undefined as any,
			},
		}
	}
	//#endregion
	//#endregion
	//#region == 事件处理 ===========================================
	override async pokeEvent(event: LgrObPokeEvent): Promise<PokeEventData> {
		const re = await super.pokeEvent(event)
		re.action = event.action
		re.suffix = event.suffix
		re.ico = event.action_img_url
		return re
	}
	override async groupDecreaseEvent(
		event: ObGroupDecreaseEvent,
	): Promise<LeaveEventData> {
		if (event.operator_id === 0) event.operator_id = event.user_id
		return super.groupDecreaseEvent(event)
	}
	//#endregion
	static match(implInfo: ImplInfo): boolean {
		return implInfo.name === 'Lagrange.OneBot'
	}

	private async parseFileData(
		data: LgrObGetGroupFile,
		groupId: number,
	): Promise<FilesData> {
		return {
			files: await Promise.all(
				data.data.files.map(async (file) => ({
					file_id: file.file_id,
					file_name: file.file_name,
					size: file.file_size,
					download_times: file.download_times,
					dead_time: file.dead_time,
					upload_time: file.upload_time,
					uploader: await this.getMemberFromGroup(
						file.uploader,
						groupId,
					),
					resource: createGroupFileResourceData(
						{
							groupId,
							fileId: file.file_id,
							fileName: file.file_name,
							appendFileName: false,
						},
						this.name,
					),
				})),
			),
			folders: await Promise.all(
				data.data.folders.map(async (folder) => ({
					folder_id: folder.folder_id,
					folder_name: folder.folder_name,
					count: folder.total_file_count,
					create_time: folder.create_time,
					creator: this.buildUnknownUser(0, folder.create_name),
				})),
			),
		}
	}

	/**
	 * 判断一个消息是否为构建转发
	 * @param msg
	 * @returns
	 */
	private isCustomForward(msg: Msg): boolean {
		const firstSeg = msg.message.at(0)
		if (!(firstSeg instanceof ForwardSeg)) return false
		if (!firstSeg.id) return true
		return false
	}

	override get selfInfo(): { [key: string]: string } {
		if (!this.botInfo.value) return {}
		return {
			...super.selfInfo,
			ntqq协议: this.botInfo.value.data.nt_protocol,
		}
	}

	override isDelete(msg: ObMsg): boolean {
		// 判断消息是否为[已删除]消息
		const runtimeData = useRuntimeData()
		if (msg.message.length !== 1) return false
		if (
			(msg.sender as ObPrivateSender | ObGroupSender).user_id !==
			Number(runtimeData.loginInfo?.uin)
		)
			return false
		if (msg.message[0].type !== 'text') return false
		if ((msg.message[0] as ObTextSeg).data.text !== '[已删除]') return false
		return true
	}
}
