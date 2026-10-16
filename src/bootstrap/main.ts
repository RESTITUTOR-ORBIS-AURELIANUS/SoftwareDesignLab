import { ShapeFactory } from '../domain/ShapeFactory.js';
import { EditorApi } from '../application/EditorApi.js';
import { LocalDocumentStore } from '../infrastructure/LocalDocumentStore.js';
import { XmlSvgCodec } from '../infrastructure/XmlSvgCodec.js';
import { CommandDispatcher } from '../cli/CommandDispatcher.js';
import { Repl } from '../cli/Repl.js';

const factory = new ShapeFactory();
const api = new EditorApi(new LocalDocumentStore(), new XmlSvgCodec(factory), factory);
await new Repl(new CommandDispatcher(api)).run(process.stdin, process.stdout, Boolean(process.stdin.isTTY && process.stdout.isTTY));
