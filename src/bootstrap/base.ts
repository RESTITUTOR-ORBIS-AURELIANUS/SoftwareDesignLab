import { Registry } from '../extensions/Registry.js';
import { ShapeFactory } from '../domain/ShapeFactory.js';
import { registerShapes } from '../../plugins/base/shapes.js';
import { BuiltinCommands } from '../../plugins/base/BuiltinCommands.js';
import { EditorApi } from '../application/EditorApi.js';
import { XmlSvgCodec } from '../infrastructure/XmlSvgCodec.js';
import type { DocumentStore } from '../application/ports/DocumentStore.js';

export function baseFactory() {
  const registry = new Registry();
  registerShapes(registry);
  return new ShapeFactory(registry);
}
export function createEditor(store: DocumentStore) {
  const factory = baseFactory();
  const api = new EditorApi(store, new XmlSvgCodec(factory), factory);
  new BuiltinCommands(api).register(factory.registry);
  return api;
}
