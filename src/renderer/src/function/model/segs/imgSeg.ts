import { autoMarkRaw } from '@renderer/function/model/utils'
import { Msg } from '@renderer/function/model/msg'
import { registerSegType, Seg } from '@renderer/function/model/segs/seg'
import type { ImgSegData, Resource } from '@renderer/function/adapter/interface'
import { Img } from '@renderer/function/model/img'
import app from '@renderer/main'
import ResourceManager from '@root/src/renderer/src/function/model/resource'

@registerSegType
@autoMarkRaw
export class ImgSeg extends Seg {
	static readonly type = 'image'
	static readonly inline = false
	resource: Resource
	summary: string
	isFace: boolean = false
	isLottie: boolean = false
	imgData: Img
	width?: number
	height?: number
	constructor(data: ImgSegData) {
		const { $t } = app.config.globalProperties
		const resource = ResourceManager.parse(data.resource)
		super(data.extra)
		this.resource = resource
		this.summary = data.summary ?? $t('[图片]')
		this.isFace = data.isFace
		this.isLottie = data.isLottie ?? false
		this.width = data.width
		this.height = data.height
		this.imgData = new Img(this.resource)
	}

	plaintext(_?: Msg): string {
		const { $t } = app.config.globalProperties
		return this.summary ?? '[' + $t('图片') + ']'
	}

	setSize(width: number, height: number): void {
		if (this.width) throw new Error('图片宽度已设置，不能重复设置')
		this.width = width
		this.height = height
	}

	override reedit(): [ImgSeg] {
		return [this]
	}

	override serializeData(): ImgSegData {
		return {
			type: 'image',
			resource: this.resource.serialize(),
			summary: this.summary,
			isFace: this.isFace,
			isLottie: this.isLottie,
			width: this.width,
			height: this.height,
			extra: this.extra,
		}
	}
}
