import { baseFactory } from '../../src/bootstrap/base.js';
import { ShapeFactory as Factory } from '../../src/domain/ShapeFactory.js';

export class ShapeFactory extends Factory {
  constructor() { super(baseFactory().registry); }
}
