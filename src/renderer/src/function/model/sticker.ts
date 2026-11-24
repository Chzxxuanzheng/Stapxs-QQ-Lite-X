import {
	StickerData,
	Resource,
} from '@root/src/renderer/src/function/adapter/interface'
import ResourceManager from '@root/src/renderer/src/function/model/resource'

export class Sticker {
	readonly resource: Resource
	readonly name: string
	readonly id: string
	width?: number
	height?: number
	constructor(data: StickerData) {
		this.resource = ResourceManager.parse(data.resource)
		this.name = data.name
		this.id = data.id
		this.width = data.width
		this.height = data.height
	}

	serialize(): StickerData {
		return {
			id: this.id,
			name: this.name,
			resource: this.resource.serialize(),
			width: this.width,
			height: this.height,
		}
	}
}
