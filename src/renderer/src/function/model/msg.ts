/*
 * @FileDescription: Msg 相关的模型
 * @Author: Mr.Lee
 * @Date: 2025/07/15
 * @Version: 1.0
 * @Description: 提供模型定义和类型声明，用于处理消息相关的数据结构。（虽然把整个项目的类型全重构了不太现实...但还是从现在开始规范些吧...）
 */

import app from '@renderer/main'
import { markRaw, shallowReactive, shallowRef } from 'vue'
import type {
	ForwardNodeData,
	MsgData,
	SegData,
} from '@renderer/function/adapter/interface'
import { popInfo } from '@renderer/function/base'
import useRuntimeData from '@renderer/state/runtimeData'
import { delay } from '@renderer/function/utils/systemUtil'
import { Time } from '@renderer/function/model/data'
import { Img } from '@renderer/function/model/img'
import { Message } from '@renderer/function/model/message'
import {
	AtSeg,
	ForwardSeg,
	LinkSeg,
	ReplySeg,
	Seg,
} from '@renderer/function/model/segs'
import { Session, TempSession } from '@renderer/function/model/session'
import { Member, User } from '@renderer/function/model/user'
import { autoMarkRaw, autoReactive } from '@renderer/function/model/utils'
import { sendStatEvent } from '@renderer/function/utils/appUtil'
import { Role } from '@renderer/function/adapter/enmu'
import { TimeoutSet } from '@renderer/function/utils/baseUtil'
import { LinkInfo, parseLinks } from '@renderer/function/utils/linkViewUtil'
import { Emoji } from '@root/src/renderer/src/function/model/emoji'

type IconData = { icon: string; rotate: boolean; desc: string; color: string }

/**
 * 聊天消息
 */
@autoMarkRaw
@autoReactive
export class Msg extends Message {
	readonly type = 'message'
	/**
	 * 消息ID
	 */
	message_id?: string
	/**
	 * 消息段列表
	 */
	message: Seg[]
	/**
	 * 消息发送者
	 */
	private readonly _sender = shallowRef<User>()
	/**
	 * 是否提及了自己
	 */
	atme: boolean = false
	/**
	 * 是否提及全体成员
	 */
	atall: boolean = false
	/**
	 * 包含的图片信息
	 */
	imgList: Img[] = []
	/**
	 * 对应的会话
	 */
	session?: Session
	/**
	 * 表情回应
	 * key: 表情id
	 * value: 操作者uid列表
	 */
	emojis = shallowReactive(
		new Map<string, { emoji: Emoji; users: string[] }>(),
	)
	/**
	 * 是否为已删除消息
	 */
	isDelete: boolean = false
	/**
	 * 连接预览
	 */
	_linkPreview = shallowRef<LinkInfo | undefined>()
	toMe: boolean = this.atme
	fromMe: boolean = false
	constructor(data: MsgData)
	constructor(segs: Seg[], sender: User, session?: Session, senderTime?: Time)
	constructor(
		arg1: Seg[] | MsgData,
		arg2?: User,
		arg3?: Session,
		arg4?: Time,
	) {
		const runtimeData = useRuntimeData()
		if (arg2) {
			// constructor(segs: Seg[], sender: user, session?: Session, senderTime?: Time)
			const segs = arg1 as Seg[]
			const sender = arg2
			const session = arg3
			const senderTime = arg4 ?? new Time(Date.now())
			super({ time: senderTime.time })
			this.message = segs
			this.sender = sender
			this.session = session
		} else {
			// constructor(data: MsgData)
			const data = arg1 as MsgData
			super(data)
			// 消息id
			this.message_id = data.message_id
			// 补充消息段
			this.message = Msg.parseSegs(data.message)
			// 补充已删除
			this.isDelete = data.isDelete
			// 判断提及自己
			for (const seg of this.message) {
				if (seg.type === 'atall') this.atall = true
				else if (
					seg instanceof AtSeg &&
					seg.user_id === runtimeData.loginInfo?.uin
				)
					this.atme = true
			}
			// 生成session
			this.session = Session.getSession(
				data.session.type,
				data.session.id,
				data.session.group_id,
			)
			// 创建被回复的表情
			for (const reactEmojiInfo of data.emojis) {
				const emoji = new Emoji(reactEmojiInfo.emoji)
				this.emojis.set(emoji.id, {
					emoji,
					users: reactEmojiInfo.users,
				})
			}

			this.sender = new User(data.sender)

			void this.session.activate().then(() => {
				// 获取发送者
				this.sender = this.session!.getUserFromData(data.sender)
			})
		}

		if (this.sender.user_id === runtimeData.loginInfo?.uin)
			this.fromMe = true

		// TODO: 文件图片支持
		let last: undefined | Img
		for (const seg of this.message) {
			if (!('imgData' in seg)) continue
			if (!(seg.imgData instanceof Img)) continue
			if (last) last.insertNext(seg.imgData)
			last = seg.imgData
			this.imgList.push(last)
		}

		// 连接预览
		const links: string[] = []
		for (const seg of this.message) {
			if (!(seg instanceof LinkSeg)) continue
			links.push(seg.url)
		}
		void parseLinks(links).then((info) => {
			if (!info) return
			this.linkPreview = info
		})
	}

	static parseSegs(data: SegData[]): Seg[] {
		return data
			.map((item) => Seg.parse(item))
			.filter((seg) => seg !== undefined)
	}

	/**
	 * 纯文本
	 */
	plaintext(): string {
		return this.message.map((seg) => seg.plaintext(this)).join('')
	}

	/**
	 * 预览消息
	 */
	override get preMsg(): string {
		if (this.session?.type === 'group') {
			return this.sender.name + ': ' + this.plaintext()
		} else {
			return this.plaintext()
		}
	}

	/**
	 * 是否存在于tx的服务器上
	 */
	get exist(): boolean {
		return true
	}

	/**
	 * 消息图标信息
	 */
	get icon(): IconData | undefined {
		return undefined
	}

	canRecall(): boolean {
		// 无会话信息不能撤回
		if (!this.session) return false
		const self = this.session.getMe() as Member
		const sender = this.sender as Member
		// 撤回其他人
		if (self instanceof Member && sender.user_id !== self.user_id) {
			if (!self.canAdmin(sender.role ?? Role.User)) return false
		}
		// 撤回自己
		if (self?.role === Role.Admin || self?.role === Role.Owner) return true
		// 超过两分钟不能撤回
		const now = Date.now()
		if (now - (this.time?.time ?? now) > 2 * 60 * 1000) return false
		return true
	}

	iconClick(): void {
		return
	}

	/**
	 * 判断是否有卡片消息
	 * @returns 是否是卡片消息
	 */
	hasCard(): boolean {
		for (const item of this.message) {
			if (item.type === 'json' || item.type === 'xml') {
				return true
			}
		}
		return false
	}

	/**
	 * 判断是否是合并转发消息
	 * @returns 是否有合并转发消息
	 */
	hasForward(): boolean {
		for (const item of this.message) {
			if (item instanceof ForwardSeg) {
				return true
			}
		}
		return false
	}

	/**
	 * 判断是否有回复消息
	 * @returns 是否有回复消息
	 */
	hasReply(): boolean {
		for (const item of this.message) {
			if (item instanceof ReplySeg) {
				return true
			}
		}
		return false
	}

	async toggleReactEmoji(emoji: Emoji): Promise<boolean> {
		const runtimeData = useRuntimeData()
		if (!runtimeData.nowAdapter?.setReaction) {
			popInfo.error('当前适配器不支持贴表情')
			return false
		}

		const me = this.session?.getMe()
		if (!me) {
			popInfo.error('获取自己信息失败！')
			return false
		}

		const userList = this?.emojis.get(emoji.id)?.users
		const hasSend = userList?.includes(me.user_id) ?? false
		const action = hasSend ? 'remove' : 'append'

		const promise = await runtimeData.nowAdapter.setReaction(
			this,
			emoji,
			action,
		)

		this.setReactEmoji(emoji, me, action)

		return (await promise) ?? false

		// 25年的非物质文化遗产：
		// lgr 贴表情不会根据是否已经有了做判断,而且我拿不到 emoji_id,不知道也没有已经贴上去了
		// 所以采用这个逻辑,添加成功按贴表情成功处理,否则尝试移除表情
	}

	/**
	 * 设置表情
	 * @param emoji 表情id
	 * @param operator 操作者
	 * @param action 添加/移除
	 */
	setReactEmoji(emoji: Emoji, operator: User, action: 'append' | 'remove') {
		const id = emoji.id
		const emojiData = this.emojis.get(id) ?? {
			emoji,
			users: [],
		}
		if (action === 'append') {
			if (emojiData.users.includes(operator.user_id)) return
			emojiData.users.push(operator.user_id)
		} else {
			const index = emojiData.users.indexOf(operator.user_id)
			if (index === -1) return
			emojiData.users.splice(index, 1)
			if (emojiData.users.length === 0) {
				this.emojis.delete(id)
				return
			}
		}
		this.emojis.set(id, { ...emojiData })
	}

	serializeData(): MsgData {
		if (!this.session) throw new Error('会话信息缺失')
		return {
			message_id: this.message_id,
			session: {
				id: this.session.id,
				group_id:
					this.session.type === 'temp'
						? (this.session as TempSession).group_id
						: undefined,
				type: this.session.type,
			},
			sender: this.sender.serializeData(),
			time: this.time?.time,
			message: this.message.map((seg) => seg.serializeData()),
			isDelete: this.isDelete,
			emojis: this.emojis
				.values()
				.map((d) => ({
					emoji: d.emoji.serialize(),
					users: d.users,
				}))
				.toArray(),
		}
	}

	copy(): typeof this {
		return new (this.constructor as typeof Msg)(
			this.serializeData(),
		) as typeof this
	}

	toForwardMsgData(): ForwardMsg {
		return new ForwardMsg({
			sender: this.sender.serializeData(),
			content: this.message.map((seg) => seg.serializeData()),
		})
	}

	get sender(): User {
		if (!this._sender.value) throw new Error('消息发送者未初始化')
		return this._sender.value
	}

	set sender(user: User) {
		this._sender.value = user
	}

	get linkPreview(): LinkInfo | undefined {
		return this._linkPreview.value
	}

	set linkPreview(info: LinkInfo) {
		this._linkPreview.value = info
	}
}

/**
 * 用户自己发送的消息
 */
export class SelfMsg extends Msg {
	state: 'notSend' | 'sending' | 'sent' | 'failed' = 'notSend'
	private static lock: number = 0
	declare session: Session
	static readonly sendIds: TimeoutSet<string> = new TimeoutSet<string>(
		5 * 60 * 1000,
	)

	protected constructor(segs: Seg[], session: Session) {
		const sender = session.getMe()
		super(segs, sender, session)
	}

	static create(segs: Seg[], session: Session): SelfMsg[] {
		const runtimeData = useRuntimeData()
		if (!runtimeData.nowAdapter) return []
		const segsList = runtimeData.nowAdapter?.splitMsg(segs)
		return segsList.map((s) =>
			markRaw(shallowReactive(new this(s, session))),
		)
	}

	static createMerge(messages: Msg[], session: Session): SelfMsg {
		const segs = [new ForwardSeg(messages)]
		return markRaw(shallowReactive(new this(segs, session)))
	}

	/**
	 * 发送消息
	 * @returns 是否发送成功
	 */
	async send(): Promise<boolean> {
		const runtimeData = useRuntimeData()
		if (!runtimeData.nowAdapter) return false
		if (this.state === 'sending') throw new Error('该消息正在发送,不能发送')
		if (this.state === 'sent')
			throw new Error('该消息已经发送成功,不能发送')
		if (!this.session) throw new Error('会话信息缺失')

		//#region 发送消息 =======================================================
		this.state = 'sending'
		SelfMsg.lock++

		const msgId = await runtimeData.nowAdapter.sendMsg(this)

		if (!msgId) {
			SelfMsg.lock--
			this.state = 'failed'
			popInfo.error('发送消息失败')
			return false
		}
		this.message_id = msgId
		// 上报信息
		sendStatEvent('send_msg', { type: this.session.type })
		//#endregion

		//#region 获取发送后真实消息 ============================================
		SelfMsg.sendIds.add(msgId)
		SelfMsg.lock--
		// 发送成功后获取消息内容
		let msg: Msg | undefined
		// 不知道为啥这里有时候会失败...重试5次吧
		for (let retry = 0; retry < 5; retry++) {
			try {
				const msgData = await runtimeData.nowAdapter.getMsg(
					this.session,
					msgId,
				)

				if (!msgData) continue

				msg = new Msg(msgData)
				break
			} catch {
				/**/
			}
			await delay(100)
		}

		if (!msg) {
			popInfo.error('更新消息失败...')
			// 不知道自己组装的消息和tx的消息有多大差距...按照sent处理吧
			this.state = 'sent'
			return true
		}
		// 更新自身内容
		if (msg.time) this.time = msg.time
		this.message = msg.message
		const oldImgs = this.imgList
		this.imgList = msg.imgList
		if (oldImgs.length > 0)
			this.session.updateImgList(oldImgs, this.imgList)
		this.state = 'sent'
		return true
		//#endregion
	}

	/**
	 * 判断该消息是否是自己发送的
	 */
	static async isSendMsg(msg: Msg): Promise<boolean> {
		if (!msg.message_id) throw new Error('消息ID缺失')
		await this.waitSendLock()
		if (this.sendIds.has(msg.message_id)) {
			this.sendIds.delete(msg.message_id)
			return true
		}
		return false
	}

	/**
	 * 等待消息发送完成
	 * @returns
	 */
	waitSend(): Promise<void> {
		const check = (resolve) => {
			if (this.state === 'sent' || this.state === 'failed') {
				resolve()
				return
			}
			setTimeout(() => check(resolve), 100)
		}
		return new Promise((resolve) => check(resolve))
	}

	/**
	 * 锁，直到所有发送结果把messageId
	 */
	static waitSendLock(): Promise<void> {
		return new Promise((resolve) => {
			const check = () => {
				if (SelfMsg.lock === 0) {
					resolve()
				} else {
					setTimeout(check, 100)
				}
			}
			check()
		})
	}

	override copy(): typeof this {
		const msg = new Msg(this.serializeData())
		if (!msg.session) throw new Error('复制消息失败，会话信息缺失')
		return markRaw(
			shallowReactive(new SelfMsg(msg.message, msg.session)),
		) as typeof this
	}

	override get exist(): boolean {
		if (this.state !== 'sent') return false
		return super.exist
	}

	override get icon(): IconData | undefined {
		if (this.state === 'sending')
			return {
				icon: 'spinner',
				rotate: true,
				desc: app.config.globalProperties.$t('正在发送'),
				color: 'var(--color-font-2)',
			}
		if (this.state === 'failed')
			return {
				icon: 'exclamation-triangle',
				rotate: false,
				desc: app.config.globalProperties.$t('发送失败'),
				color: 'var(--color-yellow)',
			}
		return super.icon
	}

	override iconClick(): void {
		if (this.state !== 'failed') return
		this.send()
	}
}

/**
 * 自身发送的预览消息
 */
export class SelfPreMsg extends Msg {
	protected constructor(segs: Seg[]) {
		super(segs, User.createMe())
	}

	/**
	 * 创建自身发送的预览消息
	 * @param segs
	 * @returns
	 */
	static create(segs: Seg[]): SelfPreMsg {
		return markRaw(new this(segs))
	}

	/**
	 * 创建自身发送的合并预览消息
	 * @param messages 消息列表
	 * @returns 合并预览消息
	 */
	static createMerge(messages: Msg[]): SelfPreMsg {
		const segs = [new ForwardSeg(messages)]
		return markRaw(
			new this(
				segs.map((seg) => {
					seg.id = '0'
					return seg
				}),
			),
		)
	}
}

/**
 * 合并转发消息
 */
@autoMarkRaw
export class ForwardMsg extends Msg {
	constructor(data: ForwardNodeData) {
		const sender = new User(data.sender)
		const message = Msg.parseSegs(data.content)
		super(message, sender)
	}

	serializeNodeData(): ForwardNodeData {
		return {
			sender: this.sender.serializeData(),
			content: this.message.map((seg) => seg.serializeData()),
		}
	}

	get sender(): User {
		return super.sender
	}
	set sender(user: User) {
		super.sender = user
	}

	override copy(): typeof this {
		return new (this.constructor as typeof ForwardMsg)(
			this.serializeNodeData(),
		) as typeof this
	}
}
