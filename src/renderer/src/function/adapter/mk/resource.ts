import {
	AdapterName,
	Resource,
	ResourceData,
} from '@root/src/renderer/src/function/adapter/interface'
import type { MilkyAdapter } from '@root/src/renderer/src/function/adapter/mk/adapter'
import { ProxyUrl } from '@root/src/renderer/src/function/model/proxyUrl'
import useRuntimeData from '@root/src/renderer/src/state/runtimeData'
import z from 'zod'

const adapterName = 'Milky' as AdapterName

const MilkyMediaResourceDataSchema = z.object({
	adapter: z.literal(adapterName),
	info: z.object({
		type: z.literal('media'),
		id: z.string(),
	}),
})

const MilkyFileResourceDataSchema = z.object({
	adapter: z.literal(adapterName),
	info: z.object({
		type: z.literal('file'),
		data: z.union([
			z.object({
				type: z.literal('group'),
				groupId: z.number(),
				fileId: z.string(),
				fileName: z.string(),
			}),
			z.object({
				type: z.literal('friend'),
				userId: z.number(),
				fileId: z.string(),
				fileName: z.string(),
				fileHash: z.string(),
				isSelfSend: z.boolean(),
			}),
		]),
	}),
})

const MilkyResourceDataSchema = z.union([
	MilkyMediaResourceDataSchema,
	MilkyFileResourceDataSchema,
])

type ResourceDataType<T extends ResourceData> = T

type MilkyMediaResourceDataType = ResourceDataType<
	z.output<typeof MilkyMediaResourceDataSchema>
>
type MilkyFileResourceDataType = ResourceDataType<
	z.output<typeof MilkyFileResourceDataSchema>
>

export class MilkyMediaResource {
	readonly adapter: AdapterName = adapterName
	state: 'ok' | 'fail' | 'loading' | 'expiration' = 'expiration'
	private id: string
	private cacheUrl: undefined | string
	private adapterInstance: MilkyAdapter
	private loadingPromise: undefined | Promise<boolean>
	private expirationTimeout: ReturnType<typeof setTimeout> | undefined
	private cacheExpirationTimeout: ReturnType<typeof setTimeout> | undefined

	constructor(
		data: MilkyMediaResourceDataType,
		adapterInstance: MilkyAdapter,
	) {
		this.adapterInstance = adapterInstance
		this.id = data.info.id
	}

	loading(): Promise<boolean> {
		if (!this.loadingPromise) this.loadingPromise = this.loadingData()
		return this.loadingPromise
	}
	serialize(): MilkyMediaResourceDataType {
		return {
			adapter: this.adapter,
			info: {
				id: this.id,
				type: 'media',
			},
		}
	}
	get blob(): undefined {
		return undefined
	}
	get url(): string | undefined {
		if (this.state === 'ok') return ProxyUrl.proxy(this.cacheUrl!)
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

		const url = await this.adapterInstance.getResourceTempUrl(this.id)
		if (url) {
			this.state = 'ok'
			this.cacheUrl = url
			this.resetCacheExpirationTimeout()
			this.resetExpirationTimeout()
			return true
		} else {
			if (this.state === 'expiration') this.state = 'fail'
			this.loadingPromise = undefined
			return false
		}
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
		return new Promise((r) => {
			if (!this.cacheUrl) return r(false)
			let settled = false
			let timer: ReturnType<typeof setTimeout> | undefined
			const finish = (ok: boolean) => {
				if (settled) return
				settled = true
				if (timer !== undefined) clearTimeout(timer)
				r(ok)
			}
			timer = setTimeout(() => finish(false), 5 * 1000)
			const img = new Image()
			img.onload = () => finish(true)
			img.onerror = () => finish(false)
			img.src = this.cacheUrl
		})
	}
}

type MilkyGroupFileResourceInfo = {
	type: 'group'
	groupId: number
	fileId: string
	fileName: string
}
type MilkyFriendFileResourceInfo = {
	type: 'friend'
	userId: number
	fileId: string
	fileName: string
	fileHash: string
	isSelfSend: boolean
}

type MilkyFileResourceInfo =
	| MilkyGroupFileResourceInfo
	| MilkyFriendFileResourceInfo

export class MilkyFileResource {
	readonly adapter: AdapterName = adapterName
	state: 'ok' | 'fail' | 'loading' | 'expiration' = 'expiration'
	private data: MilkyFileResourceInfo
	private cacheUrl: undefined | string
	private adapterInstance: MilkyAdapter
	private loadingPromise: undefined | Promise<boolean>
	private expirationTimeout: ReturnType<typeof setTimeout> | undefined

	constructor(
		data: MilkyFileResourceDataType,
		adapterInstance: MilkyAdapter,
	) {
		this.adapterInstance = adapterInstance
		this.data = data.info.data
	}

	loading(): Promise<boolean> {
		if (!this.loadingPromise) this.loadingPromise = this.loadingData()
		return this.loadingPromise
	}
	serialize(): MilkyFileResourceDataType {
		return {
			adapter: this.adapter,
			info: {
				type: 'file',
				data: this.data,
			},
		}
	}
	get blob(): undefined {
		return undefined
	}
	get url(): string | undefined {
		return ProxyUrl.proxy(`${this.cacheUrl}${this.data.fileName}`)
	}
	get remoteUrl(): string | undefined {
		return `${this.cacheUrl}${this.data.fileName}`
	}
	get canVisit(): boolean {
		const runtimeData = useRuntimeData()
		return runtimeData.tags.canCors
	}

	private async loadingData(): Promise<boolean> {
		let url: string | undefined
		if (this.data.type === 'friend') {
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

		if (url) {
			this.state = 'ok'
			this.cacheUrl = url
			this.resetExpirationTimeout()
			return true
		} else {
			if (this.state === 'expiration') this.state = 'fail'
			return false
		}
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
	adapter: MilkyAdapter,
): Resource {
	const data = MilkyResourceDataSchema.parse(resourceData)
	if (data.info.type === 'file')
		return new MilkyFileResource(
			data as MilkyFileResourceDataType,
			adapter,
		) as Resource
	else
		return new MilkyMediaResource(
			data as MilkyMediaResourceDataType,
			adapter,
		) as Resource
}

export function createMediaResourceData(
	id: string,
): MilkyMediaResourceDataType {
	return {
		adapter: adapterName,
		info: {
			type: 'media',
			id,
		},
	}
}

export function createFileResourceData(
	data: MilkyFileResourceInfo,
): MilkyFileResourceDataType {
	return {
		adapter: adapterName,
		info: {
			type: 'file',
			data,
		},
	}
}
