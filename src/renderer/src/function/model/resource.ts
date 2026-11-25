import {
	Resource,
	ResourceData,
} from '@root/src/renderer/src/function/adapter/interface'
import { ProxyUrl } from '@root/src/renderer/src/function/model/proxyUrl'
import useRuntimeData from '@root/src/renderer/src/state/runtimeData'
import { markRaw } from 'vue'
type DefaultUrlResourceType = Resource & { state: 'ok'; blob: undefined }
type DefaultBlobResourceType = Resource & { state: 'ok'; blob: Blob }

type DefaultResourceType = DefaultUrlResourceType | DefaultBlobResourceType

class UrlResource implements DefaultUrlResourceType {
	readonly state = 'ok'
	private _url: ProxyUrl
	constructor(url: string) {
		this._url = new ProxyUrl(url)
	}

	get url(): string {
		return this._url.url
	}

	get remoteUrl() {
		return this._url.raw
	}

	get blob(): undefined {
		return
	}

	get canVisit(): boolean {
		const runtime = useRuntimeData()
		return runtime.tags.canCors
	}

	async loading(): Promise<boolean> {
		return true
	}

	serialize(): ResourceData {
		return {
			info: {
				data: this._url.raw,
			},
		}
	}
}

class BlobResource implements DefaultBlobResourceType {
	readonly state = 'ok'
	readonly canVisit = true
	readonly url: string
	constructor(readonly blob: Blob) {
		this.url = URL.createObjectURL(blob)
	}

	get remoteUrl() {
		return this.url
	}

	async loading(): Promise<boolean> {
		return true
	}

	serialize(): ResourceData {
		return {
			info: {
				data: this.blob,
			},
		}
	}
}

const ResourceManager = {
	parse(resource: ResourceData): Resource {
		if (!resource.adapter) return markRaw(this.create(resource.info.data))
		const runtime = useRuntimeData()
		if (runtime.nowAdapter?.name !== resource.adapter)
			throw new Error('无法获取对应适配器')
		return markRaw(runtime.nowAdapter.getResource(resource))
	},
	create(data: string | Blob): DefaultResourceType {
		if (typeof data === 'string') return new UrlResource(data)
		else return new BlobResource(data)
	},
	createData(data: string | Blob): ResourceData {
		return {
			info: {
				data: data,
			},
		}
	},
}

export default ResourceManager
