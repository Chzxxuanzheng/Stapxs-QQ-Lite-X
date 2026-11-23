/*
 * @FileDescription: OneBot 适配器资源实现
 * @Author: Mr.Lee
 * @Date: 2025/08/06
 * @Version: 1.0
 * @Description: 定义 OneBot 适配器的资源数据与资源获取逻辑。
 */
import type {
	AdapterName,
	Resource,
	ResourceData,
} from '@renderer/function/adapter/interface'
import type { OneBotAdapter } from '@renderer/function/adapter/ob/adapter'
import type { RkeyType } from '@renderer/function/adapter/ob/type'
import { ProxyUrl } from '@renderer/function/model/proxyUrl'
import useRuntimeData from '@renderer/state/runtimeData'
import z from 'zod'

const adapterName = 'OneBot' as AdapterName

const adapterNameSchema = z.custom<AdapterName>(
	(value) => typeof value === 'string',
)

const rkeyTypeSchema = z.enum(['PRIVATE', 'GROUP', 'UNKNOWN'])

const OneBotRkeyResourceDataSchema = z.object({
	adapter: adapterNameSchema,
	info: z.object({
		type: z.literal('rkey'),
		rkeyType: rkeyTypeSchema,
		url: z.string(),
	}),
})

const OneBotGroupFileResourceDataSchema = z.object({
	adapter: adapterNameSchema,
	info: z.object({
		type: z.literal('file'),
		scene: z.literal('group'),
		groupId: z.number(),
		fileId: z.string(),
		fileName: z.string(),
		appendFileName: z.boolean().optional(),
		fallbackUrl: z.string().optional(),
	}),
})

const OneBotPrivateFileResourceDataSchema = z.object({
	adapter: adapterNameSchema,
	info: z.object({
		type: z.literal('file'),
		scene: z.literal('friend'),
		userId: z.number(),
		fileId: z.string(),
		fileHash: z.string(),
		fileName: z.string(),
		isSelfSend: z.boolean(),
		appendFileName: z.boolean().optional(),
		fallbackUrl: z.string().optional(),
	}),
})

const OneBotResourceDataSchema = z.union([
	OneBotRkeyResourceDataSchema,
	OneBotGroupFileResourceDataSchema,
	OneBotPrivateFileResourceDataSchema,
])

type OneBotRkeyResourceDataType = z.output<typeof OneBotRkeyResourceDataSchema>
type OneBotGroupFileResourceDataType = z.output<
	typeof OneBotGroupFileResourceDataSchema
>
type OneBotPrivateFileResourceDataType = z.output<
	typeof OneBotPrivateFileResourceDataSchema
>
type OneBotFileResourceDataType =
	| OneBotGroupFileResourceDataType
	| OneBotPrivateFileResourceDataType

/**
 * 去掉 url 上旧的 rkey，rkey 会在资源加载时重新获取
 * @param url 原始资源地址
 */
function removeRkey(url: string): string {
	try {
		const parsed = new URL(url)
		parsed.searchParams.delete('rkey')
		return parsed.toString()
	} catch {
		return url.replace(
			/([?&])rkey=[^&]*(&?)/,
			(_match, separator, tail) => {
				return tail ? separator : ''
			},
		)
	}
}

/**
 * 获取资源可用于发送的地址
 * @param resource 资源
 * @param errorText 资源不可用时的错误文案
 */
export async function getResourceUrl(
	resource: Resource,
	errorText = '获取资源地址失败',
): Promise<string> {
	if (resource.state !== 'ok') await resource.loading()
	if (resource.state !== 'ok') throw new Error(errorText)

	const blob = resource.blob
	if (!blob) return resource.remoteUrl

	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const dataUrl = reader.result as string
			const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
			resolve(`base64://${payload}`)
		}
		reader.onerror = () => reject(reader.error ?? new Error(errorText))
		reader.readAsDataURL(blob)
	})
}

/**
 * rkey 媒体资源
 */
export class OneBotRkeyResource {
	readonly adapter: AdapterName
	state: 'ok' | 'fail' | 'loading' | 'expiration' = 'expiration'
	private readonly data: OneBotRkeyResourceDataType['info']
	private readonly adapterInstance: OneBotAdapter
	private cacheUrl: undefined | string
	private loadingPromise: undefined | Promise<boolean>
	private expirationTimeout: ReturnType<typeof setTimeout> | undefined
	private cacheExpirationTimeout: ReturnType<typeof setTimeout> | undefined

	constructor(
		data: OneBotRkeyResourceDataType,
		adapterInstance: OneBotAdapter,
	) {
		this.data = data.info
		this.adapter = data.adapter
		this.adapterInstance = adapterInstance
	}

	loading(): Promise<boolean> {
		if (!this.loadingPromise) this.loadingPromise = this.loadingData()
		return this.loadingPromise
	}

	serialize(): OneBotRkeyResourceDataType {
		return {
			adapter: this.adapter,
			info: this.data,
		}
	}

	get blob(): undefined {
		return undefined
	}

	get url(): string | undefined {
		if (this.state === 'ok' && this.cacheUrl)
			return ProxyUrl.proxy(this.cacheUrl)
		return undefined
	}

	get remoteUrl(): string | undefined {
		if (this.state === 'ok') return this.cacheUrl
		return undefined
	}

	get canVisit(): boolean {
		if (!this.url) return false
		if (!this.url.startsWith('http')) return true
		const runtimeData = useRuntimeData()
		return runtimeData.tags.canCors
	}

	private async loadingData(): Promise<boolean> {
		const cacheOk = await this.checkUrlCache()
		if (cacheOk) {
			this.resetExpirationTimeout()
			this.state = 'ok'
			return true
		}

		const id = `${this.data.rkeyType}|||${this.data.url}`
		const url = await this.adapterInstance.getResourceTempUrl(id)
		if (url) {
			this.state = 'ok'
			this.cacheUrl = url
			this.resetCacheExpirationTimeout()
			this.resetExpirationTimeout()
			return true
		}

		if (this.state === 'expiration') this.state = 'fail'
		this.loadingPromise = undefined
		return false
	}

	private resetExpirationTimeout() {
		clearTimeout(this.expirationTimeout)
		this.expirationTimeout = setTimeout(
			this.urlExpiration.bind(this),
			10 * 1000,
		)
	}

	private resetCacheExpirationTimeout() {
		clearTimeout(this.cacheExpirationTimeout)
		this.cacheExpirationTimeout = setTimeout(
			this.cacheUrlExpiration.bind(this),
			30 * 60 * 1000,
		)
	}

	private urlExpiration() {
		clearTimeout(this.expirationTimeout)
		this.state = 'expiration'
		this.loadingPromise = undefined
	}

	private cacheUrlExpiration() {
		clearTimeout(this.cacheExpirationTimeout)
		this.urlExpiration()
		this.cacheUrl = undefined
	}

	private async checkUrlCache(): Promise<boolean> {
		return new Promise((resolve) => {
			if (!this.cacheUrl) return resolve(false)
			let settled = false
			let timer: ReturnType<typeof setTimeout> | undefined
			const finish = (ok: boolean) => {
				if (settled) return
				settled = true
				if (timer !== undefined) clearTimeout(timer)
				resolve(ok)
			}
			timer = setTimeout(() => finish(false), 5 * 1000)
			const img = new Image()
			img.onload = () => finish(true)
			img.onerror = () => finish(false)
			img.src = this.cacheUrl
		})
	}
}

/**
 * 群文件 / 私聊文件资源
 */
export class OneBotFileResource {
	readonly adapter: AdapterName
	state: 'ok' | 'fail' | 'loading' | 'expiration' = 'expiration'
	private readonly data: OneBotFileResourceDataType['info']
	private readonly adapterInstance: OneBotAdapter
	private cacheUrl: undefined | string
	private loadingPromise: undefined | Promise<boolean>
	private expirationTimeout: ReturnType<typeof setTimeout> | undefined

	constructor(
		data: OneBotFileResourceDataType,
		adapterInstance: OneBotAdapter,
	) {
		this.data = data.info
		this.adapter = data.adapter
		this.adapterInstance = adapterInstance
	}

	loading(): Promise<boolean> {
		if (!this.loadingPromise) this.loadingPromise = this.loadingData()
		return this.loadingPromise
	}

	serialize(): OneBotFileResourceDataType {
		return {
			adapter: this.adapter,
			info: this.data,
		} as OneBotFileResourceDataType
	}

	get blob(): undefined {
		return undefined
	}

	get url(): string | undefined {
		const remoteUrl = this.remoteUrl
		if (!remoteUrl) return undefined
		return ProxyUrl.proxy(remoteUrl)
	}

	get remoteUrl(): string | undefined {
		if (this.state !== 'ok' || !this.cacheUrl) return undefined
		if (this.data.appendFileName === false) return this.cacheUrl
		if (this.cacheUrl.endsWith(this.data.fileName)) return this.cacheUrl
		return `${this.cacheUrl}${this.data.fileName}`
	}

	get canVisit(): boolean {
		if (!this.url) return false
		if (!this.url.startsWith('http')) return true
		const runtimeData = useRuntimeData()
		return runtimeData.tags.canCors
	}

	private async loadingData(): Promise<boolean> {
		let url: string | undefined
		if (this.data.scene === 'friend') {
			url = await this.adapterInstance.getPrivateFileDownloadUrl(
				this.data.userId,
				this.data.fileId,
				this.data.fileHash,
				this.data.isSelfSend,
			)
		} else {
			url = await this.adapterInstance.getGroupFileDownloadUrl(
				this.data.groupId,
				this.data.fileId,
			)
		}

		if (!url) url = this.data.fallbackUrl

		if (url) {
			this.state = 'ok'
			this.cacheUrl = url
			this.resetExpirationTimeout()
			return true
		}

		if (this.state === 'expiration') this.state = 'fail'
		this.loadingPromise = undefined
		return false
	}

	private resetExpirationTimeout() {
		clearTimeout(this.expirationTimeout)
		this.expirationTimeout = setTimeout(
			() => {
				this.state = 'expiration'
				this.cacheUrl = undefined
				this.loadingPromise = undefined
			},
			10 * 60 * 1000,
		)
	}
}

export function createResource(
	resourceData: ResourceData,
	adapter: OneBotAdapter,
): Resource {
	const data = OneBotResourceDataSchema.parse(resourceData)
	if (data.info.type === 'rkey')
		return new OneBotRkeyResource(
			data as OneBotRkeyResourceDataType,
			adapter,
		) as Resource
	return new OneBotFileResource(
		data as OneBotFileResourceDataType,
		adapter,
	) as Resource
}

export function createRkeyResourceData(
	url: string,
	rkeyType: RkeyType,
	adapter: AdapterName = adapterName,
): OneBotRkeyResourceDataType {
	return {
		adapter,
		info: {
			type: 'rkey',
			rkeyType,
			url: removeRkey(url),
		},
	}
}

export function createGroupFileResourceData(
	data: {
		groupId: number
		fileId: string
		fileName: string
		appendFileName?: boolean
		fallbackUrl?: string
	},
	adapter: AdapterName = adapterName,
): OneBotGroupFileResourceDataType {
	return {
		adapter,
		info: {
			type: 'file',
			scene: 'group',
			groupId: data.groupId,
			fileId: data.fileId,
			fileName: data.fileName,
			appendFileName: data.appendFileName,
			fallbackUrl: data.fallbackUrl,
		},
	}
}

export function createPrivateFileResourceData(
	data: {
		userId: number
		fileId: string
		fileHash: string
		fileName: string
		isSelfSend: boolean
		appendFileName?: boolean
		fallbackUrl?: string
	},
	adapter: AdapterName = adapterName,
): OneBotPrivateFileResourceDataType {
	return {
		adapter,
		info: {
			type: 'file',
			scene: 'friend',
			userId: data.userId,
			fileId: data.fileId,
			fileHash: data.fileHash,
			fileName: data.fileName,
			isSelfSend: data.isSelfSend,
			appendFileName: data.appendFileName,
			fallbackUrl: data.fallbackUrl,
		},
	}
}
