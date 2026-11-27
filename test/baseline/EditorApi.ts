import { baseFactory } from '../../src/bootstrap/base.js';
import { EditorApi as Api } from '../../src/application/EditorApi.js';
import { BuiltinCommands } from '../../plugins/base/BuiltinCommands.js';
import type { DocumentStore } from '../../src/application/ports/DocumentStore.js';
import { XmlSvgCodec } from './XmlSvgCodec.js';

export class EditorApi extends Api {
  constructor(store: DocumentStore, codec: XmlSvgCodec, factory = baseFactory()) {
    super(store, codec, factory);
    new BuiltinCommands(this).register(factory.registry);
  }
}
