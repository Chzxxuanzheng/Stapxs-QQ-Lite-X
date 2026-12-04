import { handleEvent } from '@renderer/function/event'
import { Msg } from '@renderer/function/model/msg'
import {
	AtAllSeg,
	AtSeg,
	BlockquoteSeg,
	BreakSeg,
	DeleteSeg,
	EmphasisSeg,
	EmojiSeg,
	ForwardSeg,
	HeadingSeg,
	ImgSeg,
	InlineCodeSeg,
	JsonSeg,
	LinkSeg,
	ListSeg,
	ReplySeg,
	Seg,
	StrongSeg,
	TableSeg,
	TextSeg,
	ThematicBreakSeg,
	UnknownSeg,
	VideoSeg,
	XmlSeg,
} from '@renderer/function/model/segs'
import { ButtonSeg } from '@renderer/function/model/segs/buttonSeg'
import {
	GroupSession,
	Session,
	UserSession,
} from '@renderer/function/model/session'
import { Member } from '@renderer/function/model/user'
import { parseUrlFromMsg, queueWait } from '@renderer/function/utils/baseUtil'
import { shallowReactive, shallowRef, ShallowRef } from 'vue'
import type {
	AdapterInterface,
	AdapterName,
	AtAllSegData,
	AtSegData,
	BanEventData,
	BanLiftEventData,
	BreakSegData,
	ButtonSegData,
	EmojiData,
	EventData,
	FaceSegData,
	ForwardNodeData,
	ForwardSegData,
	FriendData,
	FullGroupData,
	GroupData,
	ImgSegData,
	ImplInfo,
	JoinEventData,
	JsonSegData,
	LeaveEventData,
	LinkSegData,
	MemberData,
	MsgData,
	MsgEventData,
	PokeEventData,
	RecallEventData,
	ReplySegData,
	Resource,
	ResourceData,
	SegData,
	SessionData,
	TextSegData,
	UnknownSegData,
	UserData,
	VideoSegData,
	XmlSegData,
} from '@renderer/function/adapter/interface'
import { Gender, Role } from '@renderer/function/adapter/enmu'
import { LoginInfo } from '@renderer/function/adapter/interface'
import ObInfo from '@renderer/function/adapter/ob/ObInfo.vue'
import type {
	ObAnonymousSender,
	ObAtSeg,
	ObFaceSeg,
	ObForwardNodeSeg,
	ObForwardSeg,
	ObFriendRecallEvent,
	ObGetForwardMsg,
	ObGetFriendList,
	ObGetGroupInfo,
	ObGetGroupList,
	ObGetGroupMemberInfo,
	ObGetGroupMemberList,
	ObGetLoginInfo,
	ObGetMsg,
	ObGetStrangerInfo,
	ObGetVersionInfo,
	ObGroupBanEvent,
	ObGroupDecreaseEvent,
	ObGroupIncreaseEvent,
	ObGroupRecallEvent,
	ObGroupSender,
	ObHeartEvent,
	ObImgSeg,
	ObJsonSeg,
	ObMessageEvent,
	ObMsg,
	ObNoticeEvent,
	ObPokeEvent,
	ObPrivateSender,
	ObReplySeg,
	ObSeg,
	ObSendMsg,
	ObTextSeg,
	ObVideoSeg,
	ObXmlSeg,
} from '@renderer/function/adapter/ob/type'
import {
	$t,
	getGender,
	getRole,
	isSingleSeg,
	ObConnector,
} from '@renderer/function/adapter/ob/utils'
import { logger } from '@renderer/function/base'
import QFace from '@root/src/renderer/src/function/model/qface'
import ResourceManager from '@renderer/function/model/resource'
import {
	createResource,
	getResourceUrl,
} from '@renderer/function/adapter/ob/resource'
import { parseMarkdown } from '@renderer/function/utils/markdown'
import type { Emoji } from '@renderer/function/model/emoji'
import z from 'zod'

// 定义 API 装饰器：在方法外层包裹 try/catch，失败时返回 undefined
export function api(
	_: any,
	propertyKey: string,
	descriptor: PropertyDescriptor,
) {
	const original = descriptor.value
	descriptor.value = async function (...args: any[]) {
		try {
			return await original.apply(this, args)
		} catch (err) {
			logger.error(err as Error, `[API ${propertyKey} 调用失败]:`)
			return undefined
		}
	}
}

export class OneBotAdapter implements AdapterInterface {
	readonly name: AdapterName = 'OneBot' as AdapterName
	readonly version: string = '0.0.2'
	readonly protocol: string = 'ob'
	readonly sendMsgTextType = 'text'
	heartBeatInfo = shallowReactive({
		lastBeatTime: 0,
		interval: -1,
		expectInterval: -1,
	})
	botInfo: ShallowRef<ObGetVersionInfo | undefined> = shallowRef(undefined)
	protected url: string = ''
	protected ssl: boolean = false
	protected token?: string
	protected connector: ObConnector = new ObConnector(
		this.onmessage.bind(this),
	)

	constructor() {
		this.init()
		this.bindConnector(this.connector)
	}
	/**
	 * 绑定连接对象，把连接层状态变化写入 runtimeData
	 * @param connector 连接对象（redirect 出的子类会复用同一个）
	 */
	protected bindConnector(connector: ObConnector): void {
		this.connector = connector
	}
	protected init() {
		this.segParsers['text'] = this.textParser.bind(this)
		this.segParsers['image'] = this.imageParser.bind(this)
		this.segParsers['face'] = this.faceParser.bind(this)
		this.segParsers['at'] = this.atParser.bind(this)
		this.segParsers['video'] = this.videoParser.bind(this)
		this.segParsers['forward'] = this.forwardParser.bind(this)
		this.segParsers['reply'] = this.replyParser.bind(this)
		this.segParsers['xml'] = this.xmlParser.bind(this)
		this.segParsers['json'] = this.jsonParser.bind(this)

		for (const seg of this.mdSegs) {
			this.segSerializer[seg.type] = this.mdSegSerializer.bind(this)
		}
		this.segSerializer['button'] = this.buttonSerialize.bind(this)
		this.segSerializer['image'] = this.imageSerializer.bind(this)
		this.segSerializer['emoji'] = this.emojiSerializer.bind(this)
		this.segSerializer['at'] = this.atSerializer.bind(this)
		this.segSerializer['atall'] = this.atallSerializer.bind(this)
		this.segSerializer['video'] = this.videoSerializer.bind(this)
		this.segSerializer['forward'] = this.forwardSerializer.bind(this)
		this.segSerializer['reply'] = this.replySerializer.bind(this)
		this.segSerializer['xml'] = this.xmlSerializer.bind(this)
		this.segSerializer['json'] = this.jsonSerializer.bind(this)

		this.eventProcessers['message'] = this.messageEvent.bind(this)
		this.eventProcessers['meta_event'] = this.metaEvent.bind(this)
		this.eventProcessers['notice'] = this.noticeEvent.bind(this)

		this.noticeEventProcessers['group_increase'] =
			this.groupIncreaseEvent.bind(this)
		this.noticeEventProcessers['group_decrease'] =
			this.groupDecreaseEvent.bind(this)
		this.noticeEventProcessers['group_ban'] = this.groupBanEvent.bind(this)
		this.noticeEventProcessers['group_recall'] =
			this.groupRecallEvent.bind(this)
		this.noticeEventProcessers['friend_recall'] =
			this.friendRecallEvent.bind(this)
		this.noticeEventProcessers['poke'] = this.pokeEvent.bind(this)
	}

	async connect(url: string, ssl: boolean, token?: string): Promise<boolean> {
		// 连接逻辑
		this.url = url
		this.ssl = ssl
		this.token = token

		this.resetCache()
		return await this.connector.open(url, ssl, token)
	}

	getHost(url: string): string {
		return url
	}

	splitMsg(segs: Seg[]): Seg[][] {
		const result: Seg[][] = []
		let currentSegs: Seg[] = []
		for (const seg of segs) {
			if (isSingleSeg(seg)) {
				if (currentSegs.length) result.push(currentSegs)
				currentSegs = []
				result.push([seg])
			} else {
				currentSegs.push(seg)
			}
		}
		result.push(currentSegs)
		return result
	}

	async close(): Promise<true> {
		// 关闭连接（连接层幂等、不抛错；nowAdapter 由 login/UI 层负责）
		await this.connector.close()
		return true
	}

	async redirect(): Promise<AdapterInterface | undefined> {
		const implInfo = await this.getImplInfo()
		if (!implInfo) return undefined

		const LagrangeOneBot = (
			await import('@renderer/function/adapter/ob/LagrangeOneBot')
		).default
		const NapCatOneBot = (
			await import('@renderer/function/adapter/ob/NapCapOneBot')
		).default
		const LLBTOneBot = (
			await import('@renderer/function/adapter/ob/LLBotOneBot')
		).default
		if (LagrangeOneBot.match(implInfo))
			return new LagrangeOneBot(this.connector, this.botInfo.value)
		if (NapCatOneBot.match(implInfo))
			return new NapCatOneBot(this.connector, this.botInfo.value)
		if (LLBTOneBot.match(implInfo))
			return new LLBTOneBot(this.connector, this.botInfo.value)
		return undefined
	}

	async getAdapterInfo(): Promise<{ [key: string]: string } | undefined> {
		// 获取适配器信息
		const data: ObGetVersionInfo = await this.connector.send(
			'get_version_info',
			{},
		)
		return data.data
	}

	optInfo() {
		// 返回适配器信息页面的组件
		return ObInfo
	}

	//#region == API ===============================================
	//#region == 基础消息 ======================
	@api
	async getLoginInfo(): Promise<LoginInfo> {
		const data: ObGetLoginInfo = await this.connector.send(
			'get_login_info',
			{},
		)
		return {
			uin: data.data.user_id.toString(),
			nickname: data.data.nickname,
		}
	}

	@api
	async getImplInfo(): Promise<ImplInfo | undefined> {
		// 获取协议段信息
		const data: ObGetVersionInfo = await this.connector.send(
			'get_version_info',
			{},
		)
		// 更新 botInfo
		this.botInfo.value = data
		return {
			name: data.data.app_name,
			version: data.data.app_version,
		}
	}

	/**
	 * 获取资源实例
	 * @param data 资源数据
	 */
	getResource(data: ResourceData): Resource | undefined {
		try {
			return createResource(data, this)
		} catch {
			return undefined
		}
	}

	/**
	 * 获取临时资源地址
	 * @param _id 资源 ID
	 */
	async getResourceTempUrl(_id: string): Promise<string | undefined> {
		return undefined
	}

	/**
	 * 获取群文件下载地址
	 * @param _groupId 群号
	 * @param _fileId 文件 ID
	 */
	async getGroupFileDownloadUrl(
		_groupId: number,
		_fileId: string,
	): Promise<string | undefined> {
		return undefined
	}

	/**
	 * 获取私聊文件下载地址
	 * @param _userId 用户 ID
	 * @param _fileId 文件 ID
	 * @param _fileHash 文件哈希
	 * @param _isSelfSend 是否为自己发送
	 */
	async getPrivateFileDownloadUrl(
		_userId: number,
		_fileId: string,
		_fileHash: string,
		_isSelfSend: boolean,
	): Promise<string | undefined> {
		return undefined
	}
	//#endregion

	//#region == 获取消息 ======================
	// 获取用户信息没这个里面的数据,这个保存下,到时候往这里面查资料
	protected friendListCache: FriendData[] | null = null
	@api
	async getFriendList(useCache: boolean = true): Promise<FriendData[]> {
		if (useCache && this.friendListCache) return this.friendListCache

		const friendData = new Map<number, FriendData>()
		// 加载好友列表
		const data: ObGetFriendList = await this.connector.send(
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
					id: '0', // 默认分类ID为0
					name: $t('好友'), // 默认分类名称
				},
			})
		}

		this.friendListCache = Array.from(friendData.values())

		return this.friendListCache
	}

	private groupListCache?: GroupData[]
	@api
	async getGroupList(useCache: boolean = true): Promise<GroupData[]> {
		if (useCache && this.groupListCache) return this.groupListCache

		const groupData = new Map<number, GroupData>()
		// 加载群组列表
		const data: ObGetGroupList = await this.connector.send(
			'get_group_list',
			{},
		)
		for (const group of data.data) {
			if (groupData.has(group.group_id)) continue
			groupData.set(group.group_id, {
				id: group.group_id.toString(),
				name: group.group_name,
				avatar: this.getGroupAvatar(group.group_id),
				fullInfo: false,
			})
		}

		this.groupListCache = Array.from(groupData.values())

		return this.groupListCache
	}

	@api
	async getGroupInfo(
		groupId: string,
		useCache: boolean = true,
	): Promise<FullGroupData | undefined> {
		let name: string | undefined
		// 优先复用群列表缓存中的群名称，避免额外请求
		if (useCache) {
			if (!this.groupListCache) await this.getGroupList(true)
			name = this.groupListCache?.find(
				(group) => group.id === groupId,
			)?.name
		}
		// 缓存中没有命中或强制刷新时，向协议端请求群信息
		if (name === undefined || !useCache) {
			const data: ObGetGroupInfo = await this.connector.send(
				'get_group_info',
				{ group_id: Number(groupId) },
			)
			name = data.data.group_name
			// 同步更新群列表缓存中的群名称
			const cached = this.groupListCache?.find(
				(group) => group.id === groupId,
			)
			if (cached) cached.name = name
		}
		return {
			id: groupId,
			name: name ?? '',
			avatar: this.getGroupAvatar(Number(groupId)),
			fullInfo: true,
		}
	}

	@api
	async getUserInfo(
		userId: string,
		useCache: boolean = true,
	): Promise<UserData> {
		const userIdNum = Number(userId)
		// 获取用户信息
		const data: ObGetStrangerInfo = await this.connector.send(
			'get_stranger_info',
			{
				user_id: userIdNum,
				no_cache: !useCache,
			},
		)
		if (!this.friendListCache) await this.getFriendList()
		const baseInfo = this.friendListCache?.find((f) => f.id === userId)
		const user = this.buildUnknownUser(userIdNum)
		user.remark = baseInfo?.remark
		user.nickname = baseInfo?.nickname || data.data.nickname
		user.regTime = Date.now()
		user.age = data.data.age
		user.sex = getGender(data.data.sex)
		return user
	}

	@api
	async getMemberList(
		group: GroupSession,
		_: boolean,
	): Promise<MemberData[]> {
		const data: ObGetGroupMemberList = await this.connector.send(
			'get_group_member_list',
			{ group_id: group.id },
		)
		return data.data.map((item) => this.parseMember(item, group.id))
	}

	/**
	 * 获取行内表情
	 */
	@api
	async getEmoji(): Promise<Map<string, EmojiData[]> | undefined> {
		const result = new Map<string, EmojiData[]>()

		result.set(
			'超级表情',
			QFace.superList.map(this.createEmojiDataFromId.bind(this)),
		)
		result.set(
			'小黄脸表情',
			QFace.normalList.map(this.createEmojiDataFromId.bind(this)),
		)
		result.set(
			'emoji 表情',
			QFace.emojiList.map(this.createEmojiDataFromId.bind(this)),
		)

		return result
	}

	/**
	 * 获取表情回应表情
	 */
	@api
	async getReactableEmoji(): Promise<Map<string, EmojiData[]> | undefined> {
		const result = new Map<string, EmojiData[]>()

		result.set(
			'全部表情',
			QFace.reactableApngId.map(this.createEmojiDataFromId.bind(this)),
		)
		result.set(
			'Emoji表情',
			QFace.reactableEmojiId.map(this.createEmojiDataFromId.bind(this)),
		)

		return result
	}
	//#endregion

	//#region == 群聊相关 ======================
	@api
	async setMemberCard(
		group: GroupSession,
		mem: Member,
		card: string,
	): Promise<true> {
		await this.connector.send('set_group_card', {
			group_id: group.id,
			user_id: mem.user_id,
			card: card,
		})
		return true
	}
	@api
	async setMemberTitle(
		group: GroupSession,
		mem: Member,
		title: string,
	): Promise<true> {
		await this.connector.send('set_group_special_title', {
			group_id: group.id,
			user_id: mem.user_id,
			special_title: title,
		})
		return true
	}
	@api
	async banMember(
		group: GroupSession,
		mem: Member,
		time: number,
	): Promise<true> {
		await this.connector.send('set_group_ban', {
			group_id: group.id,
			user_id: mem.user_id,
			duration: time,
		})
		return true
	}
	@api
	async kickMember(group: GroupSession, mem: Member): Promise<true> {
		await this.connector.send('set_group_kick', {
			group_id: group.id,
			user_id: mem.user_id,
		})
		return true
	}
	//#region == 消息相关 ===========================
	@api
	async getForwardMsg(
		forwardId: string,
		msg?: ObMsg,
	): Promise<ForwardNodeData[]> {
		const { data }: ObGetForwardMsg = await this.connector.send(
			'get_forward_msg',
			{
				id: forwardId,
			},
		)
		return await Promise.all(
			data.message.map((node) => this.nodeParser(node, msg)),
		)
	}
	@api
	async getMsg(_: Session, msgId: string): Promise<MsgData | undefined> {
		const data: ObGetMsg = await this.connector.send('get_msg', {
			message_id: msgId,
		})
		if (!data.data) return undefined

		// 解析消息
		const msgData = await this.parseMsg(data.data)
		return msgData
	}
	@api
	async sendMsg(msg: Msg): Promise<string> {
		const message = await this.serializeMsg(msg)
		let data: ObSendMsg
		if (msg.session instanceof UserSession) {
			data = await this.connector.send('send_private_msg', {
				user_id: msg.session.id,
				message: message,
			})
		} else if (msg.session instanceof GroupSession) {
			data = await this.connector.send('send_group_msg', {
				group_id: msg.session.id,
				message: message,
			})
		} else {
			throw new Error('OneBot 不支持发送临时会话消息')
		}
		if (!data.data.message_id)
			throw new Error('发送消息失败，返回值无message_id')

		return data.data.message_id.toString()
	}
	@api
	async recallMsg(msg: Msg): Promise<true> {
		await this.connector.send('delete_msg', {
			message_id: msg.message_id,
		})
		return true
	}
	//#endregion
	//#endregion
	//#endregion

	//#region == 消息相关 ===========================================
	async parseMsg(data: ObMsg): Promise<MsgData> {
		const message = await this.parseSeg(data.message, data)

		// 组装发送者信息
		let sender: UserData
		if (data.message_type === 'group' && data.sub_type === 'anonymous') {
			const msgSender = data.sender as ObAnonymousSender
			sender = this.buildUnknownUser(Number(msgSender.id), msgSender.id)
		} else {
			const msgSender = data.sender as ObPrivateSender | ObGroupSender
			const id = Number(msgSender.user_id)
			sender = this.buildUnknownUser(id, msgSender.nickname)
			sender.sex = getGender(msgSender.sex)
			if (msgSender.age) sender.age = msgSender.age
		}
		return {
			message_id: data.message_id.toString(),
			session: this.parseSession(data),
			sender: sender,
			time: data.time,
			message: message,
			isDelete: this.isDelete(data),
			emojis: [],
		}
	}
	parseSession(data: ObMessageEvent | ObMsg): SessionData {
		let session_info
		// 组装会话信息
		if (data.message_type === 'group') {
			session_info = {
				id: data.group_id,
				type: 'group',
			}
		} else if (
			data.message_type === 'private' &&
			data.sub_type === 'group'
		) {
			session_info = {
				id: data.user_id,
				group_id: data.group_id,
				type: 'temp',
			}
		} else {
			session_info = {
				id: data.user_id,
				type: 'user',
			}
		}
		return session_info
	}
	async serializeMsg(msg: Msg): Promise<ObSeg<string, any>[]> {
		const data = await Promise.all(
			msg.message.map((seg) => this.serializeSeg(seg)),
		)
		return data
	}

	//#region == 反序列化 ===========================
	segParsers: Record<
		string,
		(data: ObSeg<any, any>, msg?: ObMsg) => Promise<SegData[]>
	> = {}
	async parseSeg(data: ObSeg<string, any>, msg?: ObMsg): Promise<SegData[]>
	async parseSeg(data: ObSeg<string, any>[], msg?: ObMsg): Promise<SegData[]>
	async parseSeg(
		data: ObSeg<string, any> | ObSeg<string, any>[],
		msg?: ObMsg,
	): Promise<SegData[]> {
		if (Array.isArray(data)) {
			const segsList = await Promise.all(
				data.map((d) => this.parseSeg(d, msg)),
			)
			const result: SegData[] = []
			for (const segs of segsList) {
				result.push(...segs)
			}
			return result
		} else {
			try {
				const parser = this.segParsers[data.type]
				if (parser) return await parser(data, msg)
				return [this.unknownParser(data)]
			} catch (err) {
				logger.error(
					err as Error,
					'消息段解析失败:' + JSON.stringify(data),
				)
				return [{ type: 'error' }]
			}
		}
	}
	async textParser(
		data: ObTextSeg,
		_?: ObMsg,
	): Promise<(TextSegData | LinkSegData | BreakSegData)[]> {
		const result: (TextSegData | LinkSegData | BreakSegData)[] = []
		for (const seg of data.data.text.split('\n')) {
			const textAndLinkList = parseUrlFromMsg(seg)
			for (const textOrLink of textAndLinkList) {
				if (textOrLink.type === 'txt') {
					result.push({
						type: 'text',
						text: textOrLink.content,
					})
				} else {
					const name = textOrLink.content
					const url = name.startsWith('http')
						? name
						: `https://${name}`
					result.push({
						type: 'link',
						name,
						url,
					})
				}
			}
			result.push({ type: 'break' })
		}

		result.pop()

		return result
	}
	async imageParser(data: ObImgSeg, _?: ObMsg): Promise<ImgSegData[]> {
		return [
			{
				type: 'image',
				resource: ResourceManager.createData(data.data.url),
				isFace: false,
			},
		]
	}
	async faceParser(
		data: ObFaceSeg,
		msg?: ObMsg,
	): Promise<FaceSegData[] | ImgSegData[]> {
		const id = Number(data.data.id)
		const emoji = QFace.get(id)
		if (msg?.message.length === 1 && emoji?.superValue)
			return [
				{
					type: 'image',
					resource: ResourceManager.createData(emoji.superValue),
					isFace: true,
					isLottie: true,
					width: 300,
					height: 300,
					summary: emoji.description,
					extra: this.createExtra({
						type: 'super-face',
						id: data.data.id,
					}),
				},
			]
		else return [{ type: 'emoji', face: this.createEmojiDataFromId(id) }]
	}
	async atParser(
		data: ObAtSeg,
		_?: ObMsg,
	): Promise<AtSegData[] | AtAllSegData[]> {
		if (data.data.qq === 'all') {
			return [
				{
					type: 'atall',
				},
			]
		} else {
			return [
				{
					type: 'at',
					user_id: data.data.qq,
				},
			]
		}
	}
	async videoParser(data: ObVideoSeg, _?: ObMsg): Promise<VideoSegData[]> {
		return [
			{
				type: 'video',
				resource: ResourceManager.createData(data.data.url),
			},
		]
	}
	async forwardParser(
		data: ObForwardSeg,
		msg?: ObMsg,
	): Promise<ForwardSegData[]> {
		const id: string = data.data.id
		const nodes = await this.getForwardMsg(id, msg)
		if (!nodes) throw new Error('获取合并转发消息失败')
		return [
			{
				type: 'forward',
				id,
				content: nodes,
			},
		]
	}
	async replyParser(data: ObReplySeg, _?: ObMsg): Promise<ReplySegData[]> {
		return [
			{
				type: 'reply',
				id: data.data.id,
			},
		]
	}
	async xmlParser(data: ObXmlSeg, _?: ObMsg): Promise<XmlSegData[]> {
		return [
			{
				type: 'xml',
				data: data.data.data,
				id: crypto.randomUUID(),
			},
		]
	}
	async jsonParser(data: ObJsonSeg, _?: ObMsg): Promise<JsonSegData[]> {
		const jsonData = JSON.parse(data.data.data)
		return [
			{
				type: 'json',
				data: data.data.data,
				id: jsonData['app'],
			},
		]
	}
	async markdownParser(
		data: ObSeg<string, any>,
		_?: ObMsg,
	): Promise<SegData[]> {
		return await parseMarkdown(data.data.content, {
			image: async (node) => {
				const url = node.url ?? ''
				// alt 形如 "图片 #1050px #3109px"
				const imageSizeRe =
					/^(.*?)\s*#\s*(\d+(?:\.\d+)?)px\s*#\s*(\d+(?:\.\d+)?)px\s*$/
				const size = imageSizeRe.exec(node.alt ?? '')
				const seg: ImgSegData = {
					type: 'image',
					resource: ResourceManager.createData(url),
					isFace: false,
				}
				if (size) {
					seg.summary = size[1].trim() || undefined
					seg.width = Math.round(Number(size[2]))
					seg.height = Math.round(Number(size[3]))
				} else if (node.alt) {
					seg.summary = node.alt
				}
				return [seg]
			},
			link: async (node, parser) => {
				const url = node.url ?? ''
				const name = parser.getPlaintext(node.children ?? []).trim()

				if (url.startsWith('%7B%22version%22%3A')) return []

				// 回复人
				if (url.startsWith('mqqapi://markdown/mention?')) {
					const arg = new URL(url).searchParams
					return [
						{
							type: 'at',
							user_id: arg.get('at_tinyid') ?? '0',
						} as AtSegData,
					]
				}

				// 按钮消息
				// "mqqapi://aio/inlinecmd?command=%E7%AD%BE%E5%88%B0%E8%AE%BE%E7%BD%AE&enter=false&reply=false"
				if (url.startsWith('mqqapi://')) {
					return [
						{
							type: 'button',
							cmd: 'todo',
							name: name,
						} as ButtonSegData,
					]
				}

				return [
					{
						type: 'link',
						url,
						name: name || url,
					} as LinkSegData,
				]
			},
		})
	}

	unknownParser(data: ObSeg<string, any>, _?: ObMsg): UnknownSegData {
		return {
			type: 'unknown',
			segType: data.type,
			data: data,
		}
	}
	async nodeParser(
		data: ObForwardNodeSeg,
		msg?: ObMsg,
	): Promise<ForwardNodeData> {
		const sender = this.buildUnknownUser(Number(data.data.user_id))
		sender.nickname = data.data.nickname
		return {
			sender,
			content: await this.parseSeg(data.data.content, msg),
		}
	}
	//#endregion

	//#region == 序列化 =============================
	segSerializer: Record<string, (data: any) => Promise<ObSeg<string, any>>> =
		{}
	async serializeSeg(seg: Seg): Promise<ObSeg<string, any>>
	async serializeSeg(seg: Seg[]): Promise<ObSeg<string, any>[]>
	async serializeSeg(
		seg: Seg | Seg[],
	): Promise<ObSeg<string, any> | ObSeg<string, any>[]> {
		if (Array.isArray(seg)) {
			const originSegs = await Promise.all(
				seg.map((d) => this.serializeSeg(d)),
			)
			const result: ObSeg<string, any>[] = []
			let cacheText = ''
			for (const originSeg of originSegs) {
				if (originSeg.type === 'text') {
					cacheText += originSeg.data.text
				} else {
					if (cacheText) {
						result.push({
							type: 'text',
							data: {
								text: cacheText,
							},
						})
						cacheText = ''
					}
					result.push(originSeg)
				}
			}
			if (cacheText) {
				result.push({
					type: 'text',
					data: {
						text: cacheText,
					},
				})
				cacheText = ''
			}
			return result
		} else {
			const serializer = this.segSerializer[seg.type]
			if (serializer) return await serializer(seg)
			return this.unmatchSerializer(seg)
		}
	}
	protected readonly mdSegs = [
		BlockquoteSeg,
		BreakSeg,
		DeleteSeg,
		EmphasisSeg,
		HeadingSeg,
		InlineCodeSeg,
		LinkSeg,
		ListSeg,
		StrongSeg,
		TableSeg,
		TextSeg,
		ThematicBreakSeg,
	]
	async mdSegSerializer(seg: Seg): Promise<ObTextSeg> {
		return {
			type: 'text',
			data: {
				text: seg.plaintext(),
			},
		}
	}
	async buttonSerialize(seg: ButtonSeg): Promise<ObTextSeg> {
		return {
			type: 'text',
			data: {
				text: `[按钮:${seg.name}]`,
			},
		}
	}
	async textSerializer(seg: TextSeg): Promise<ObTextSeg> {
		return {
			type: 'text',
			data: {
				text: seg.text,
			},
		}
	}
	async imageSerializer(
		seg: ImgSeg,
	): Promise<ObSeg<'image', unknown> | ObSeg<'face', unknown>> {
		const superFace = this.getSuperFace(seg)
		if (superFace) return superFace
		const url = await this.getUrlFromResource(seg.resource)
		return {
			type: 'image',
			data: {
				url,
				file: url,
			},
		}
	}
	async emojiSerializer(
		seg: EmojiSeg,
	): Promise<ObFaceSeg | ObTextSeg | ObImgSeg> {
		const id = this.getFaceIdFromEmoji(seg.face)
		if (id && id < 1000) {
			return {
				type: 'face',
				data: {
					id: id.toString(),
				},
			}
		}
		const face = seg.face

		if (!face.content)
			return {
				type: 'text',
				data: {
					text: seg.plaintext(),
				},
			}

		if (id && face.type === 'image')
			return {
				type: 'text',
				data: {
					text: String.fromCodePoint(id),
				},
			}

		if (face.type === 'text')
			return {
				type: 'text',
				data: {
					text: face.content,
				},
			}
		const url = await this.getUrlFromResource(face.content)
		return {
			type: 'image',
			data: {
				file: url,
				url,
			},
		}
	}
	async atSerializer(seg: AtSeg): Promise<ObAtSeg> {
		return {
			type: 'at',
			data: {
				qq: seg.user_id.toString(),
			},
		}
	}
	async atallSerializer(_: AtAllSeg): Promise<ObAtSeg> {
		return {
			type: 'at',
			data: {
				qq: 'all',
			},
		}
	}
	async videoSerializer(seg: VideoSeg): Promise<ObVideoSeg> {
		const url = await this.getUrlFromResource(seg.resource)
		return {
			type: 'video',
			data: {
				file: url,
				url,
			},
		}
	}
	async forwardSerializer(seg: ForwardSeg): Promise<ObForwardSeg> {
		const id = seg.id
		if (!id) throw new Error('合并转发消息没id无法序列化为标准Ob消息')

		return {
			type: 'forward',
			data: {
				id: id,
			},
		}
	}
	async replySerializer(seg: ReplySeg): Promise<ObReplySeg> {
		return {
			type: 'reply',
			data: {
				id: seg.id,
			},
		}
	}
	async xmlSerializer(seg: XmlSeg): Promise<ObXmlSeg> {
		return {
			type: 'xml',
			data: {
				data: seg.data,
			},
		}
	}
	async jsonSerializer(seg: JsonSeg): Promise<ObJsonSeg> {
		return {
			type: 'json',
			data: {
				data: seg.data,
			},
		}
	}
	async unknownSerializer(seg: UnknownSeg): Promise<ObSeg<string, any>> {
		return seg.data as ObSeg<string, any>
	}
	async nodeSerializer(msg: Msg): Promise<ObForwardNodeSeg> {
		return {
			type: 'node',
			data: {
				nickname: msg.sender.name,
				user_id: msg.sender.user_id.toString(),
				content: await this.serializeSeg(msg.message),
			},
		}
	}
	unmatchSerializer(seg: Seg): ObSeg<string, any> {
		const data = {}
		for (const key in seg) {
			if (key === 'type') continue
			data[key] = seg[key]
		}
		return {
			type: seg.type,
			data: data,
		}
	}
	//#endregion
	//#endregion

	//#region == 事件相关 ===========================================
	eventProcessers: Record<
		string,
		(event: any) => Promise<EventData | undefined>
	> = {}
	async messageEvent(event: ObMessageEvent): Promise<MsgEventData> {
		const process = async (data: ObMessageEvent) => {
			if (data.sub_type === 'other')
				throw new Error('不支持 other 类型的消息')
			if (data.sub_type === 'notice')
				throw new Error('不支持 notice 类型的消息')

			const originMsg: ObMsg = {
				time: data.time,
				message_type: data.message_type,
				sub_type: data.sub_type,
				message_id: data.message_id,
				real_id: 0,
				sender: data.sender,
				message: data.message,
				user_id: data.user_id,
				group_id: data?.group_id,
			}

			const msgData = await this.parseMsg(originMsg)
			const out: MsgEventData = {
				type: 'msg',
				message: msgData,
				message_id: data.message_id.toString(),
				time: data.time,
				session: msgData.session,
			}
			return out
		}
		const sessionId =
			event.message_type === 'group' ? event.group_id : event.user_id
		return await queueWait(
			process(event),
			`${event.message_type}-${sessionId}`,
		)
	}
	async metaEvent(event: ObHeartEvent): Promise<undefined> {
		if (event.meta_event_type !== 'heartbeat') return

		if (this.heartBeatInfo.expectInterval === -1) {
			this.heartBeatInfo.expectInterval = event.interval / 1000
			this.heartBeatInfo.lastBeatTime = event.time
			return
		}

		this.heartBeatInfo.interval =
			event.time - this.heartBeatInfo.lastBeatTime
		this.heartBeatInfo.lastBeatTime = event.time
		this.heartBeatInfo.expectInterval = event.interval / 1000
	}
	noticeEventProcessers: Record<
		string,
		(event: any) => Promise<EventData | undefined>
	> = {}
	async noticeEvent(event: ObNoticeEvent): Promise<undefined | EventData> {
		const eventType =
			event.notice_type === 'notify' ? event.sub_type : event.notice_type
		const processor = this.noticeEventProcessers[eventType ?? '']
		if (!processor) return
		const sessionId = event.group_id || event.user_id
		const type = event.group_id ? 'group' : 'user'
		return await queueWait(processor(event), `${type}-${sessionId}`)
	}
	async groupIncreaseEvent(
		event: ObGroupIncreaseEvent,
	): Promise<JoinEventData> {
		const user = await this.getMemberFromGroup(
			event.user_id,
			event.group_id,
		)
		const eventOperator =
			event.operator_id === event.user_id ? undefined : event.operator_id
		const approveOperator =
			event.sub_type === 'approve' ? eventOperator : undefined
		const inviteOperator =
			event.sub_type === 'invite' ? eventOperator : undefined
		const operator = approveOperator
			? await this.getMemberFromGroup(approveOperator, event.group_id)
			: undefined
		const inviter = inviteOperator
			? await this.getMemberFromGroup(inviteOperator, event.group_id)
			: undefined
		return {
			type: 'join',
			session: {
				id: event.group_id.toString(),
				type: 'group',
			},
			user,
			operator,
			inviter,
			time: event.time,
		}
	}
	async groupDecreaseEvent(
		event: ObGroupDecreaseEvent,
	): Promise<LeaveEventData> {
		const user = await this.getMemberFromGroup(
			event.user_id,
			event.group_id,
		)
		const operator = event.operator_id
			? await this.getMemberFromGroup(event.operator_id, event.group_id)
			: user
		return {
			type: 'leave',
			session: {
				id: event.group_id.toString(),
				type: 'group',
			},
			user,
			operator,
			time: event.time,
		}
	}
	async groupBanEvent(
		event: ObGroupBanEvent,
	): Promise<BanEventData | BanLiftEventData> {
		const user = await this.getMemberFromGroup(
			event.user_id,
			event.group_id,
		)
		const operator = await this.getMemberFromGroup(
			event.operator_id,
			event.group_id,
		)
		if (event.sub_type === 'ban') {
			return {
				type: 'ban',
				session: {
					id: event.group_id.toString(),
					type: 'group',
				},
				user,
				operator,
				time: event.time,
				duration: event.duration,
			}
		} else {
			return {
				type: 'banLift',
				session: {
					id: event.group_id.toString(),
					type: 'group',
				},
				user,
				operator,
				time: event.time,
			}
		}
	}
	async groupRecallEvent(
		event: ObGroupRecallEvent,
	): Promise<RecallEventData> {
		return {
			type: 'recall',
			session: {
				id: event.group_id.toString(),
				type: 'group',
			},
			user: this.buildUnknownUser(event.user_id),
			operator: this.buildUnknownUser(event.operator_id),
			time: event.time,
			recallId: event.message_id.toString(),
			suffix: '',
		}
	}
	async friendRecallEvent(
		event: ObFriendRecallEvent,
	): Promise<RecallEventData> {
		return {
			type: 'recall',
			session: {
				id: event.user_id.toString(),
				type: 'user',
			},
			user: this.buildUnknownUser(event.user_id),
			operator: this.buildUnknownUser(event.user_id),
			time: event.time,
			recallId: event.message_id.toString(),
			suffix: '',
		}
	}
	async pokeEvent(event: ObPokeEvent): Promise<PokeEventData> {
		let session: SessionData
		if (event.group_id) {
			session = {
				id: event.group_id.toString(),
				type: 'group',
			}
		} else {
			session = {
				id: event.user_id.toString(),
				type: 'user',
			}
		}
		const sender = this.buildUnknownUser(event.user_id)
		const target = this.buildUnknownUser(event.target_id)
		return {
			type: 'poke',
			session,
			sender,
			target,
			action: '戳了戳',
			suffix: '',
			ico: 'https://tianquan.gtimg.cn/nudgeaction/item/0/expression.jpg',
			time: event.time,
		}
	}
	//#endregion
	get selfInfo(): { [key: string]: string } {
		if (!this.botInfo.value) return {}
		return {
			协议端名称: this.botInfo.value.data.app_name,
			协议端版本: this.botInfo.value.data.app_version,
			'OneBot 版本': this.botInfo.value.data.protocol_version,
		}
	}
	protected onmessage(data: any) {
		return this.handleEvent(data)
	}

	/**
	 * 事件处理
	 * @param event 事件
	 * @returns
	 */
	protected handleEvent(event: any) {
		const eventProcessor = this.eventProcessers[event.post_type]
		if (!eventProcessor) return
		eventProcessor(event).then((data) => {
			if (!data) return
			handleEvent(data)
		})
	}

	private resetCache() {
		// 重置缓存
		this.friendListCache = null
	}

	//#region == 用户相关 =======================
	/**
	 * 构建一个信息不全的用户
	 * @param id 用户ID
	 * @param nickname 昵称
	 */
	protected buildUnknownUser(id: number, nickname?: string): UserData {
		return {
			id: id.toString(),
			regTime: 0,
			avatar: this.getUserAvatar(id),
			nickname: nickname ?? id.toString(),
			bot: this.isRobot(id),
			age: 0,
			sex: Gender.Unknown,
		}
	}
	/**
	 * 解析群成员信息
	 * @param member 群成员信息
	 * @param groupId 群ID
	 */
	protected parseMember(
		member: ObGetGroupMemberInfo['data'],
		groupId: string | number,
	): MemberData {
		const data = this.buildUnknownUser(
			member.user_id,
			member.nickname,
		) as MemberData
		data.card = member.card === '' ? undefined : member.card
		data.group_id = groupId.toString()
		data.join_time = member.join_time
		data.last_sent_time = member.last_sent_time
		data.role = getRole(member.role)
		data.sex = getGender(member.sex)
		data.age = member.age

		const titleInfo: string[] = [`Lv.${member.level ?? 1}`]
		if (member.title) titleInfo.push(member.title)

		data.title = titleInfo.join(' ')
		data.unfriendly = member.unfriendly

		return data
	}
	/**
	 * 从群组中获取成员信息，获取失败时返回保底数据
	 * @param memberId 成员ID
	 * @param groupId 群ID
	 */
	protected async getMemberFromGroup(
		memberId: number,
		groupId: number,
	): Promise<MemberData> {
		try {
			const data: ObGetGroupMemberInfo = await this.connector.send(
				'get_group_member_info',
				{
					group_id: groupId,
					user_id: memberId,
				},
			)
			if (data?.data) return this.parseMember(data.data, groupId)
		} catch (err) {
			logger.error(err as Error, `获取群成员信息失败: ${memberId}`)
		}
		return {
			...this.buildUnknownUser(memberId),
			group_id: groupId.toString(),
			join_time: 0,
			last_sent_time: 0,
			title: '',
			role: Role.User,
			unfriendly: false,
		}
	}
	//#endregion
	//#region == 头像相关 =======================
	/**
	 * 获取用户头像链接
	 * @param id 用户ID
	 */
	protected getUserAvatar(id: number | string): ResourceData {
		return ResourceManager.createData(
			`https://q1.qlogo.cn/g?b=qq&s=0&nk=${id}`,
		)
	}
	protected getGroupAvatar(id: number | string): ResourceData {
		return ResourceManager.createData(`https://p.qlogo.cn/gh/${id}/${id}/0`)
	}
	//#endregion

	protected isRobot(id: string | number): boolean {
		id = +id
		if (id >= 4010000000 && id <= 4019999999) return true
		if (id >= 2854196301 && id <= 2854216399) return true
		if (id >= 3889000000 && id <= 3889999999) return true
		if (id === 66600000) return true
		return false
	}

	protected readonly superFaceExtraSchema = z.object({
		type: z.literal('super-face'),
		id: z.string(),
	})
	/**
	 * 从消息段的额外信息中还原超级表情的 face 段
	 * @param seg 消息段
	 */
	protected getSuperFace(seg: Seg): ObFaceSeg | undefined {
		const data = this.getExtra(seg, this.superFaceExtraSchema)
		if (!data) return undefined
		return {
			type: 'face',
			data: {
				id: data.id,
			},
		}
	}
	/**
	 * 读取消息段中属于当前适配器的额外信息
	 * @param seg 消息段
	 * @param schema 校验规则
	 */
	protected getExtra<T extends z.ZodType>(
		seg: SegData,
		schema: T,
	): z.output<T> | undefined {
		const obj = seg.extra?.[this.name]
		if (!obj) return undefined
		const { data } = schema.safeParse(obj)
		return data
	}
	/**
	 * 构造写入消息段的额外信息
	 * @param data 额外信息
	 */
	protected createExtra<T>(data: T): Record<AdapterName, T> {
		const result = {}
		result[this.name] = data
		return result
	}
	/**
	 * 从资源中获取可发送的地址
	 * @param resource 资源
	 */
	protected getUrlFromResource(resource: Resource): Promise<string> {
		return getResourceUrl(resource, $t('获取下载连接失败'))
	}

	/**
	 * 根据 QQ 表情 id 构造表情数据
	 * @param id 表情 id
	 */
	protected createEmojiDataFromId(id: number): EmojiData {
		const emoji = QFace.get(id)
		if (!emoji)
			return {
				type: 'text',
				id: ':unknown:',
				name: '未知表情',
			}
		if (emoji.type === 'apng')
			return {
				type: 'image',
				id: `:qq-${id}:`,
				name: emoji.description,
				content: ResourceManager.createData(emoji.value),
			}
		return {
			type: 'text',
			id: `:qq-${id}:`,
			name: emoji.description,
			content: emoji.value,
		}
	}

	/**
	 * 根据协议端返回的原始表情 id 构造表情数据
	 * 部分协议端会返回 unicode 或非纯数字 id，此时退化为文本表情
	 * @param id 原始表情 id
	 */
	protected createEmojiDataFromRawId(id: string): EmojiData {
		if (id.trim() !== '' && Number.isInteger(Number(id)))
			return this.createEmojiDataFromId(Number(id))
		return {
			type: 'text',
			id,
			name: id,
			content: id,
		}
	}

	/**
	 * 从表情数据还原 QQ 表情 id
	 * @param emoji 表情
	 */
	protected getFaceIdFromEmoji(emoji: Emoji): number | false {
		const stringId = emoji.id.replace(':qq-', '').replace(':', '')
		if (Number.isInteger(+stringId)) return +stringId
		return false
	}

	protected isDelete(_: ObMsg): boolean {
		return false
	}
}

export default new OneBotAdapter()
