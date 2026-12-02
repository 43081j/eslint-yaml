import {type Document, type Node, type Pair, type CST, type LineCounter} from 'yaml';

export interface Root {
  type: 'root';
  tokens: CST.Token[];
  contents: Document[];
  lineCounter: LineCounter;
}

export type NodeLike = Node | Document | Pair;
