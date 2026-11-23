import { autoMarkRaw } from '@renderer/function/model/utils'
import { Msg } from '@renderer/function/model/msg'
import { registerSegType, Seg } from '@renderer/function/model/segs/seg'
import type {
	FileSegData,
	Resource,
} from '@renderer/function/adapter/interface'
import { getSizeFromBytes } from '@root/src/renderer/src/function/utils/systemUtil'
import app from '@renderer/main'
import { urlDownload } from '@root/src/renderer/src/function/utils/baseUtil'
import ResourceManager from '@root/src/renderer/src/function/model/resource'
import { popInfo } from '@root/src/renderer/src/function/base'
import { shallowRef } from 'vue'

@registerSegType
@autoMarkRaw
export class FileSeg extends Seg {
	static readonly type = 'file'
	static readonly inline = false
	name: string
	file_id?: string
	resource: Resource
	size: number
	ext: string
	_fileView = shallowRef<
		{ url: string; ext: string; txt?: string } | undefined
	>()
	static readonly viewerSupport = [
		'jpg',
		'jpeg',
		'png',
		'gif',
		'bmp',
		'webp',
		'mp4',
		'avi',
		'mkv',
		'flv',
		'txt',
		'md',
	]
	constructor(data: FileSegData) {
		const resource = ResourceManager.parse(data.resource)
		super(data.extra)
		if (!data.file_id) throw new Error('文件ID缺失')
		this.file_id = data.file_id
		this.name = data.name
		this.size = data.size
		this.ext = this.name.split('.').pop() || 'unknown'
		this.resource = resource

		void this.loadingPreviewData()
	}

	get formatSize(): string {
		const { $t } = app.config.globalProperties

		if (!this.size) return $t('未知大小')
		return getSizeFromBytes(this.size)
	}

	plaintext(_?: Msg): string {
		const { $t } = app.config.globalProperties

		return this.name ?? '[' + $t('文件') + ']'
	}

	get fileView(): { url: string; ext: string; txt?: string } | undefined {
		return this._fileView.value
	}

	async download(): Promise<boolean> {
		if (this.resource.state !== 'ok') await this.resource.loading()
		if (this.resource.state !== 'ok') {
			const $t = app.config.globalProperties.$t
			popInfo.error($t('获取文件资源失败'))
			return false
		}
		urlDownload(this.resource.url)
		return true
	}

	override reedit(): [FileSeg] {
		return [this]
	}

	override serializeData(): FileSegData {
		if (!this.file_id) throw new Error('文件ID缺失')
		return {
			type: 'file',
			name: this.name,
			size: this.size,
			file_id: this.file_id,
			extra: this.extra,
			resource: this.resource.serialize(),
		}
	}

	private async loadingPreviewData() {
		if (this.resource.state !== 'ok') await this.resource.loading()
		if (!this.resource.canVisit) return

		if (!FileSeg.viewerSupport.includes(this.ext)) return undefined
		this._fileView.value = {
			url: this.resource.url,
			ext: this.ext,
		}
	}
}
