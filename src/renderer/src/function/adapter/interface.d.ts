/*
 * @FileDescription: 适配器接口定义
 * @Author: Mr.Lee
 * @Date: 2025/08/06
 * @Version: 1.0
 * @Description: 定义适配器的基本接口，所有适配器应当实现这个的接口。
 */
import { type Component } from 'vue'
import { GroupFile, GroupFileFolder } from '@renderer/function/model/file'
import { Msg } from '@renderer/function/model/msg'
import { Resource } from '@renderer/function/model/resource'
import {
	GroupSession,
	Session,
	UserSession,
} from '@renderer/function/model/session'
import { Member, User } from '@renderer/function/model/user'
import { Gender, Role } from '@renderer/function/adapter/enmu'
import { Seg } from '@renderer/function/model/segs'
import { Emoji } from '@root/src/renderer/src/function/model/emoji'

declare const brand: unique symbol

type Brand<T, B extends string> = T & { readonly [brand]: B }

export type SendMsgTextType = 'md' | 'text'

export type AdapterName = Brand<string, 'AdapterName'>

/**
 * 资源缩略图参数
 */
export interface ResourceThumbnailOptions {
	width: number
	height: number
	method?: 'crop' | 'scale'
}

export interface AdapterInterface {
	// 基础信息
	/**
	 * 适配器名称
	 */
	name: AdapterName
	/**
	 * 适配器版本
	 */
	version: string
	/**
	 * 协议类型简称，如 ob（onebot），mk（milky）
	 */
	protocol: string
	/**
	 * 返回自身适配器的信息页面
	 */
	optInfo?(): Component
	/**
	 * 连接到协议段
	 * @param url 协议层路径
	 * @param ssl 是否使用 SSL
	 * @param token 访问令牌
	 * @returns 是否连接成功
	 */
	connect(url: string, ssl: boolean, token: string): Promise<boolean>
	close(): Promise<true | undefined>
	/**
	 * 重定向到其他适配器
	 */
	redirect?(): Promise<AdapterInterface | undefined>
	/**
	 * 获取当前适配器信息
	 */
	getAdapterInfo(): Promise<{ [key: string]: string } | undefined>

	//#region == 归一化工具 ==========================================
	/**
	 * 从 URL 里获取 host
	 * @param url
	 */
	getHost(url: string): string
	/**
	 * 把一个消息分为若干个符合该适配器要求的消息
	 * @param url
	 */
	splitMsg(segs: Seg[]): Seg[][]
	get sendMsgTextType(): SendMsgTextType
	//#endregion

	//#region == API ===============================================
	//#region  == 基础信息 =====================
	/**
	 * 获取登陆基本信息
	 * @return 返回登录信息(uin, 昵称)
	 */
	getLoginInfo(): Promise<LoginInfo | undefined>
	/**
	 * 获取协议段信息
	 */
	getImplInfo(): Promise<ImplInfo | undefined>
	//#endregion

	//#region == 获取信息 ======================
	/**
	 * 获取好友列表
	 * @param useCache 是否使用缓存
	 */
	getFriendList(useCache?: boolean): Promise<FriendData[] | undefined>
	/**
	 * 获取群组列表
	 * @param useCache 是否使用缓存
	 */
	getGroupList(useCache?: boolean): Promise<GroupData[] | undefined>
	/**
	 * 获取用户信息
	 * @param userId 用户id
	 * @param useCache 是否使用缓存
	 */
	getUserInfo(
		userId: string,
		useCache?: boolean,
	): Promise<UserData | undefined>
	/**
	 * 获取群信息
	 * @param groupId 群号
	 * @param useCache 是否使用缓存
	 */
	getGroupInfo(
		groupId: string,
		useCache?: boolean,
	): Promise<FullGroupData | undefined>
	/**
	 * 获取群成员信息
	 * @param group 群组会话
	 * @param useCache 是否使用缓存
	 */
	getMemberList(
		group: GroupSession,
		useCache?: boolean,
	): Promise<MemberData[] | undefined>
	/**
	 * 获取群公告信息
	 * @param group
	 */
	getGroupAnnouncement?(
		group: GroupSession,
	): Promise<GroupAnnouncementData[] | undefined>
	/**
	 * 获取群重要消息
	 * @param group
	 */
	getImportantMsg?(
		group: GroupSession,
	): Promise<ImportantMsgData[] | undefined>
	/**
	 * 获取表情
	 */
	getEmoji?(): Promise<Map<string, EmojiData[]> | undefined>
	/**
	 * 获取用户自定义表情
	 * @returns 表情图片地址列表；undefined 表示加载失败
	 */
	getSticker?(): Promise<Map<string, StickerData[]> | undefined>
	/**
	 * 获取支持贴表情的表情
	 */
	getReactableEmoji?(): Promise<Map<string, EmojiData[]> | undefined>
	/**
	 * 获取资源实例
	 * @param id 资源 ID
	 */
	getResource(data: ResourceData): Resource | undefined
	//#endregion

	//#region == 群聊相关 ======================
	/**
	 * 设置群名称
	 * @param group 群组
	 * @param name 新名称
	 */
	setGroupName?(group: GroupSession, name: string): Promise<true | undefined>
	/**
	 * 为群成员设置新的群内名称
	 * @param group 群组
	 * @param mem 群成员
	 * @param card 新名称
	 */
	setMemberCard?(
		group: GroupSession,
		mem: Member,
		card: string,
	): Promise<true | undefined>
	/**
	 * 为群成员设置头衔,头衔为''或者没有时表示清除头衔
	 * @param group
	 * @param mem
	 * @param title
	 */
	setMemberTitle?(
		group: GroupSession,
		mem: Member,
		title: string,
	): Promise<true | undefined>
	/**
	 * 群禁言
	 * @param group 群组
	 * @param mem 被禁言的成员
	 * @param time 禁言时间 (s)
	 */
	banMember?(
		group: GroupSession,
		mem: Member,
		time: number,
	): Promise<true | undefined>
	/**
	 * 踢出群成员
	 * @param group 群组
	 * @param mem 群成员
	 */
	kickMember?(group: GroupSession, mem: Member): Promise<true | undefined>
	/**
	 * 退出群组
	 * @param group 群组
	 */
	leaveGroup?(group: GroupSession): Promise<true | undefined>
	//#endregion

	//#region == 消息相关 ======================
	/**
	 * 设置已读消息
	 * @param session 目标会话
	 * @param msg 目标消息
	 */
	setMsgReaded?(session: Session, msg: Msg): Promise<true | undefined>
	/**
	 * 获取消息
	 * @param session 会话
	 * @param msgId 消息id
	 */
	getMsg(session: Session, msgId: string): Promise<MsgData | undefined>
	/**
	 * 获取消息历史
	 * @param session 会话
	 * @param count 获取消息数量
	 * @param start 起始消息
	 */
	getHistoryMsg?(
		session: Session,
		count: number,
		start?: Msg,
	): Promise<MsgData[] | undefined>
	/**
	 * 发送消息
	 * @param session 目标会话
	 * @param msg 消息内容
	 */
	sendMsg(msg: Msg): Promise<string | undefined>
	/**
	 * 撤回消息
	 * @param msg 要撤回的消息
	 */
	recallMsg?(msg: Msg): Promise<true | undefined>
	/**
	 * 群聊发送戳一戳
	 * @param session 当前会话
	 * @param target 目标成员
	 */
	sendGroupPoke?(
		session: GroupSession,
		target: Member,
	): Promise<true | undefined>
	/**
	 * 私聊发送戳一戳
	 * @param session
	 */
	sendPrivatePoke?(session: UserSession): Promise<true | undefined>
	/**
	 * 设置消息表情响应
	 * @param msg 要设置表情的消息
	 * @param emoji 表情
	 * @param action 行为
	 * @returns 返回是否成功
	 */
	setReaction?(
		msg: Msg,
		emoji: Emoji,
		action: 'append' | 'remove',
	): Promise<true | undefined>
	//#endregion

	//#region == 文件相关 ======================
	/**
	 * 获取群文件根目录
	 * @param group 群组会话
	 */
	getGroupFile?(group: GroupSession): Promise<FilesData | undefined>
	/**
	 * 获取群文件夹内容
	 * PS: 文件夹对象塞GroupSession不知道为啥会报循环错误,所以用的是groupId
	 * @param groupId 群组id
	 * @param folderId 文件夹id
	 */
	getGroupFolderFile?(
		group: GroupSession,
		folderId: string,
	): Promise<FilesData | undefined>
	/**
	 * 发送文件到群里
	 * @param group
	 * @param file
	 * @param fold
	 */
	sendGroupFile?(
		group: GroupSession,
		file: File,
		fold?: GroupFileFolder,
	): Promise<string | undefined>
	/**
	 * 发送文件到私聊
	 * @param session
	 * @param file
	 */
	sendPrivateFile?(
		session: UserSession,
		file: File,
	): Promise<string | undefined>
	/**
	 * 创建群文件夹
	 * @param group
	 * @param folderName
	 */
	createFileFolder?(
		group: GroupSession,
		folderName: string,
	): Promise<string | undefined>
	/**
	 * 删除群文件
	 * @param file
	 */
	deleteGroupFile?(file: GroupFile): Promise<true | undefined>
	/**
	 * 删除群文件夹
	 * @param folder
	 */
	deleteGroupFileFolder?(folder: GroupFileFolder): Promise<true | undefined>
	/**
	 * 重命名群文件
	 * @param file
	 * @param newName
	 */
	renameGroupFile?(
		file: GroupFile,
		newName: string,
	): Promise<true | undefined>
	/**
	 * 重命名群文件夹
	 * @param folder
	 * @param newName
	 */
	renameGroupFileFolder?(
		folder: GroupFileFolder,
		newName: string,
	): Promise<true | undefined>
	//#endregion
	//#region == 个人信息 ======================
	/**
	 * 设置昵称
	 * @param nickname 新昵称
	 */
	setNickname?(nickname: string): Promise<true | undefined>
	/**
	 * 设置个性签名
	 * @param sign 新签名
	 */
	setSign?(sign: string): Promise<true | undefined>
	//#endregion
	//#endregion
}
//#region == API响应 ===============================================
/**
 * 基本登陆信息
 */
export interface LoginInfo {
	uin: string
	nickname: string
}
/**
 * 协议段信息
 */
export interface ImplInfo {
	name: string // 协议段名称
	version: string // 协议段版本
}
/**
 * 群会话数据
 */
export type GroupData = {
	id: string // 群ID
	name: string // 群名称
	avatar?: ResourceData // 头像
	remark?: string // 备注
} & (
	| {
			fullInfo: true
			desc?: string // 描述
			created_time?: number // 创建时间
	  }
	| {
			fullInfo: false
	  }
)
/**
 * 完整群会话数据
 */
export type FullGroupData = GroupData & { fullInfo: true }
/**
 * 用户信息数据
 */
export interface UserData {
	id?: string // 用户ID
	avatar?: ResourceData // 头像
	remark?: string // 备注
	nickname: string // 昵称
	longNick?: string // 个性签名
	remark?: string // 备注
	regTime: number | string // 注册时间
	bot: boolean // 是否是机器人
	age: number // 年龄
	sex: Gender // 性别
	class?: {
		id: string
		name: string
	}
}
export interface FriendData extends UserData {
	id: string // 用户ID
	class: {
		id: string
		name: string
	}
}
/**
 * 群成员信息数据
 */
export interface MemberData extends UserData {
	card?: string // 群内名称
	group_id: string // 群ID
	join_time: number // 加入时间
	last_sent_time: number // 最后发言时间
	title: string // 头衔
	nickname: string // 昵称
	role: Role // 角色
	unfriendly: boolean // 不友好记录
	banTime?: number // 禁言时间，单位秒
}
/**
 * 群公告数据
 */
export interface GroupAnnouncementData {
	content: string // 公告内容
	img?: string // 图片url
	time: number // 发布时间
	sender: UserData // 发布者ID
	is_read?: boolean // 是否已读
	read_num?: number // 已读人数
}

/**
 * 群文件数据
 */
export interface GroupFileData {
	file_id: string // 文件ID
	file_name: string // 文件名
	size: number // 文件大小，单位字节
	download_times: number // 下载次数
	dead_time?: number // 过期时间
	upload_time: number // 上传时间
	uploader: UserData // 上传者ID
	resource: ResourceData // 资源
}

/**
 * 群文件夹数据
 */
export interface GroupFolderData {
	folder_id: string // 文件夹ID
	folder_name: string // 文件夹名称
	count: number // 文件数量
	create_time: number // 创建时间GroupFile
	creator: UserData // 创建者ID
}

export type FilesData = { files: GroupFileData[]; folders: GroupFolderData[] }

export interface SessionData {
	id: string // 会话ID
	group_id?: string // 临时会话群ID
	type: 'group' | 'user' | 'temp' // 会话类型
}
//#endregion

//#region == 事件 ==================================================
export type MessageEventType =
	| 'msg'
	| 'recall'
	| 'ban'
	| 'banLift'
	| 'poke'
	| 'join'
	| 'leave'
	| 'reaction'
export type SessionEventType = MessageEventType
export type EventType = SessionEventType | 'unknown'
export interface EventData {
	type: EventType // 事件类型
	time: number // 事件发生时间戳
}
/**
 * 和会话绑定的事件数据
 */
export interface SessionEventData extends EventData {
	type: SessionEventType // 事件类型
	session: SessionData // 事件发生的会话
}

/**
 * 携带有 Message 的事件数据
 */
export interface MessageEventData extends SessionEventData {
	type: MessageEventType // 事件类型
}
/**
 * 表情回应事件数据
 */
export interface ReactionEventData extends MessageEventData {
	type: 'reaction' // 事件类型
	operator: UserData // 操作者
	message_id: string // 被响应的消息ID
	emoji: EmojiData // 表情ID
	action: 'append' | 'remove' // 添加还是删除
}
/**
 * 新消息事件
 */
export interface MsgEventData extends MessageEventData {
	type: 'msg' // 事件类型
	message: MsgData // 消息数据
	message_id: string // 事件携带通知的消息ID
}
/**
 * 撤回消息事件
 */
export interface RecallEventData extends MessageEventData {
	type: 'recall' // 事件类型
	recallId: string // 被撤回的消息ID
	suffix: string // 撤回消息后缀
	user: UserData // 撤回消息的用户信息
	operator: UserData // 撤回操作员信息
}
/**
 * 禁言事件
 */
export interface BanEventData extends MessageEventData {
	type: 'ban' // 事件类型
	user: UserData // 被禁言的用户ID
	operator: UserData // 操作员信息
	duration: number // 禁言时间，单位秒
}
/**
 * 解除禁言事件
 */
export interface BanLiftEventData extends MessageEventData {
	type: 'banLift' // 事件类型
	user: UserData // 被解禁的用户ID
	operator: UserData // 操作员信息
}
/**
 * 戳一戳事件
 */
export interface PokeEventData extends MessageEventData {
	type: 'poke' // 事件类型
	sender: UserData // 发送者信息
	target: UserData // 被戳一戳的用户信息
	action: string // 戳一戳动作
	suffix: string // 戳一戳后缀
	ico: string // 戳一戳图片链接
}
/**
 * 用户加入事件
 */
export interface JoinEventData extends MessageEventData {
	type: 'join' // 事件类型
	user: UserData // 加入的用户信息
	operator?: UserData // 操作员信息
	inviter?: UserData // 邀请者信息
}
/**
 * 群成员离开事件
 */
export interface LeaveEventData extends MessageEventData {
	type: 'leave' // 事件类型
	user: UserData // 离开的用户信息
	operator: UserData // 操作员信息
}
/**
 * 未知事件数据
 */
export interface UnknownEventData extends EventData {
	type: 'unknown' // 事件类型
	data: object // 原始数据
}
//#endregion

//#region == 消息 ==================================================

/**
 * 消息
 */
export interface MsgData {
	message_id?: string // 消息ID
	session: SessionData // 会话信息
	sender: UserData // 发送者信息
	time?: number // 发送时间戳
	message: SegData[] // 消息内容段
	isDelete: boolean // 是否是已删除消息
	emojis: MsgReactionInfo[] // 贴表情信息
}

/**
 * 群重要消息数据
 */
export interface ImportantMsgData {
	operator?: UserData // 操作员信息
	operator_time?: number // 操作时间戳
	msg: MsgData // 设置的消息
}
//#endregion

//#region == 消息段 ================================================
export interface SegData {
	type: string // 消息段类型
	extra?: ExtraInfo // 额外信息
}

//#region == Markdown ==================================
type MdChildren = SegData[]
export interface BlockquoteSegData extends SegData {
	type: 'blockquote' // 消息段类型
	children: MdChildren // 文本内容
}
export interface BreakSegData extends SegData {
	type: 'break' // 消息段类型
}
export interface CodeSegData extends SegData {
	type: 'code' // 消息段类型
	content: string // 代码内容
	lang: string // 语言
}
export interface DeleteSegData extends SegData {
	type: 'delete' // 消息段类型
	children: MdChildren // 文本内容
}
export interface EmphasisSegData extends SegData {
	type: 'emphasis' // 消息段类型
	children: MdChildren // 文本内容
}
export interface HeadingSegData extends SegData {
	type: 'heading' // 消息段类型
	level: 1 | 2 | 3 | 4 | 5 | 6 // 标题等级
	children: MdChildren // 文本内容
}
export interface InlineCodeSegData extends SegData {
	type: 'inline-code' // 消息段类型
	content: string // 代码内容
}
export interface LinkSegData extends SegData {
	type: 'link' // 消息段类型
	url: string // 连接
	name: string // 显示名称
}
export interface ListSegData extends SegData {
	type: 'list' // 消息段类型
	children: MdChildren[] // 列表内容
	ordered: boolean // 是否为有序列表
}
export interface StrongSegData extends SegData {
	type: 'strong' // 消息段类型
	children: MdChildren // 加粗内容
}
export interface TextSegData extends SegData {
	type: 'text' // 消息段类型
	text: string // 文本内容
}
export interface ThematicBreakSegData extends SegData {
	type: 'thematic-break' // 消息段类型
}
export interface TableSegData extends SegData {
	type: 'table'
	head: MdChildren[]
	content: MdChildren[][]
}
export type PlaintextSegData = TextSegData | LinkSegData | BreakSegData
export type MdSegData =
	| BlockquoteSegData
	| BreakSegData
	| CodeSegData
	| DeleteSegData
	| EmphasisSegData
	| HeadingSegData
	| InlineCodeSegData
	| LinkSegData
	| ListSegData
	| StrongSegData
	| TextSegData
	| ThematicBreakSegData
	| TableSegData
//#endregion

export interface ImgSegData extends SegData {
	type: 'image' // 消息段类型
	resource: ResourceData // 图片链接
	isFace: boolean // 是否是表情图片
	isLottie?: boolean // 是否是Lottie
	summary?: string // 预览信息
	width?: number // 图片宽度
	height?: number // 图片高度
}
export interface FaceSegData extends SegData {
	type: 'emoji' // 消息段类型
	face: EmojiData // 表情数据
}
export interface AtSegData extends SegData {
	type: 'at' // 消息段类型
	user_id: string // 被艾特的用户ID
	text?: string // 被艾特的用户昵称
}
export interface AtAllSegData extends SegData {
	type: 'atall' // 消息段类型
}
export interface FileSegData extends SegData {
	type: 'file' // 消息段类型
	name: string // 文件名称
	size: number // 文件大小，单位字节
	file_id: string // 文件ID
	resource: ResourceData // 资源
}
export interface VideoSegData extends SegData {
	type: 'video' // 消息段类型
	resource: ResourceData // 视频链接
}
// 正常的合并转发没几层...就一并解析了吧
export interface ForwardSegData extends SegData {
	type: 'forward' // 消息段类型
	id: string // 合并转发ID
	content: ForwardNodeData[] // 转发内容
}
export interface ReplySegData extends SegData {
	type: 'reply' // 消息段类型
	id: string // 回复的消息ID
}
export interface ButtonSegData extends SegData {
	type: 'button' // 消息类型
	name: string // 按钮显示的名称
	cmd: string // 要执行的命令
}
export interface XmlSegData extends SegData {
	type: 'xml' // 消息段类型
	data: string // XML内容
	id: string // XML ID
}
export interface JsonSegData extends SegData {
	type: 'json' // 消息段类型
	data: string // JSON内容
	id: string // JSON ID
}

export interface UnknownSegData extends SegData {
	type: 'unknown' // 消息段类型
	segType: string // 未知的消息段类型
	data: object // 原始数据
}

export interface ErrorSegData extends SegData {
	type: 'error' // 消息段类型
}

/**
 * 合并转发节点
 */
export interface ForwardNodeData {
	sender: UserData // 发送者信息
	content: SegData[] // 消息内容段
}
//#endregion

//#region == 杂项 ==================================================
export type ExtraInfo = Record<string, Record<AdapterName, any>>

export type Resource = {
	adapter?: AdapterName
	loading(): Promise<boolean>
	serialize(): ResourceData
} & (
	| {
			get state(): 'fail' | 'loading' | 'expiration'
			get blob(): undefined
			get url(): undefined
			get remoteUrl(): undefined
			get canVisit(): false
	  }
	| {
			get state(): 'ok'
			get blob(): undefined | Blob
			get url(): string
			get remoteUrl(): string
			get canVisit(): boolean
	  }
)

export type ResourceData = {
	adapter?: AdapterName
	info: Record<string, any>
}

export interface StickerData {
	id: string
	resource: ResourceData
	name: string
	width?: number
	height?: number
}

export interface TextEmojiData {
	id: string // id
	type: 'text' // 类型
	name: string // 名称
	content?: string // 内容
}

export interface ImageEmojiData {
	id: string // id
	type: 'image' // 类型
	name: string // 名称
	content?: Resource // 内容
}
export type EmojiData = TextEmojiData | ImageEmojiData

export interface MsgReactionInfo {
	emoji: EmojiData
	users: string[]
}
//#endregion
