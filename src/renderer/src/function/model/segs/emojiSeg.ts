import { autoMarkRaw } from '@renderer/function/model/utils'
import { Msg } from '@renderer/function/model/msg'
import { registerSegType, Seg } from '@renderer/function/model/segs/seg'
import type { FaceSegData } from '@renderer/function/adapter/interface'
import { Emoji } from '@root/src/renderer/src/function/model/emoji'

@registerSegType
@autoMarkRaw
export class EmojiSeg extends Seg {
	static readonly type = 'emoji'
	static readonly inline = true
	readonly face: Emoji
	constructor(data: FaceSegData) {
		super(data.extra)
		this.face = new Emoji(data.face)
	}

	plaintext(_?: Msg): string {
		return '[' + this.face.name + ']'
	}

	override reedit(): [EmojiSeg] {
		return [this]
	}

	override serializeData(): FaceSegData {
		return {
			type: 'emoji',
			face: this.face.serialize(),
			extra: this.extra,
		}
	}
}
