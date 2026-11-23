import { autoMarkRaw } from '@renderer/function/model/utils'
import { Msg } from '@renderer/function/model/msg'
import { registerSegType, Seg } from '@renderer/function/model/segs/seg'
import type {
	Resource,
	VideoSegData,
} from '@renderer/function/adapter/interface'
import app from '@renderer/main'
import ResourceManager from '@root/src/renderer/src/function/model/resource'

@registerSegType
@autoMarkRaw
export class VideoSeg extends Seg {
	static readonly type = 'video'
	static readonly inline = false
	resource: Resource
	constructor(data: VideoSegData) {
		const resource = ResourceManager.parse(data.resource)
		if (!resource) throw new Error('加载资源错误')
		super(data.extra)
		this.resource = resource
	}
	plaintext(_?: Msg): string {
		const { $t } = app.config.globalProperties
		return '[' + $t('视频') + ']'
	}

	override reedit(): [VideoSeg] {
		return [this]
	}

	override serializeData(): VideoSegData {
		return {
			type: 'video',
			resource: this.resource.serialize(),
			extra: this.extra,
		}
	}
}
