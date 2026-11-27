import { baseFactory } from '../src/bootstrap/base.js';
import { EditorApi as Api } from '../src/application/EditorApi.js';
import { BuiltinCommands } from '../plugins/base/commands.js';
import { ShapeFactory as Factory } from '../src/domain/ShapeFactory.js';
import { XmlSvgCodec as Codec } from '../src/infrastructure/XmlSvgCodec.js';
import type { DocumentStore } from '../src/application/ports/DocumentStore.js';

export class ShapeFactory extends Factory { constructor() { super(baseFactory().registry); } }
export class XmlSvgCodec extends Codec { constructor(factory = baseFactory()) { super(factory); } }
export class EditorApi extends Api {
  constructor(store: DocumentStore, codec: XmlSvgCodec, factory = baseFactory()) {
    super(store, codec, factory);
    new BuiltinCommands(this).register(factory.registry);
  }
}
