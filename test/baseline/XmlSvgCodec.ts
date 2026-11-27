import { baseFactory } from '../../src/bootstrap/base.js';
import { XmlSvgCodec as Codec } from '../../src/infrastructure/XmlSvgCodec.js';

export class XmlSvgCodec extends Codec {
  constructor(factory = baseFactory()) { super(factory); }
}
