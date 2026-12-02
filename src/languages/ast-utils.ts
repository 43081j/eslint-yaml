import {CST, isPair, isNode, isDocument} from 'yaml';
import type {NodeLike, Root} from './types.js';

export function getFirstTokenWithSource(
  token: CST.Token
): CST.Token | undefined {
  switch (token.type) {
    case 'document': {
      if (token.start.length > 0) {
        return token.start[0];
      }
      if (token.value) {
        return token.value;
      }
      if (token.end && token.end.length > 0) {
        return token.end[0];
      }
      break;
    }
    case 'block-map': {
      if (token.items.length > 0) {
        const first = token.items[0];
        if (first.start.length > 0) {
          return first.start[0];
        }
        if (first.key) {
          return first.key;
        }
        if (first.sep && first.sep.length > 0) {
          return first.sep[0];
        }
        if (first.value) {
          return first.value;
        }
      }
      break;
    }
    case 'block-seq': {
      if (token.items.length > 0) {
        const first = token.items[0];
        if (first.start.length > 0) {
          return first.start[0];
        }
        if (first.value) {
          return first.value;
        }
      }
      break;
    }
    case 'flow-collection': {
      return token.start;
    }
  }
  return token;
}

export function getTokenForNodeOrToken(
  node: NodeLike | CST.Token,
  nodeEnd?: boolean
): CST.Token | undefined {
  let token: CST.Token | undefined;
  if (isNode(node) || isPair(node) || isDocument(node)) {
    token = getNodeToken(node, nodeEnd);
  } else {
    token = node;
  }
  if (!token) {
    return undefined;
  }
  return getFirstTokenWithSource(token);
}

export function getNodeToken(
  node: NodeLike,
  end?: boolean
): CST.Token | undefined {
  if (isNode(node)) {
    return node.srcToken;
  }
  if (isPair(node) && node.srcToken) {
    if (end) {
      return node.srcToken.value;
    }
    if (node.srcToken.start.length > 0) {
      return node.srcToken.start[0];
    }
    return node.srcToken.key ?? undefined;
  }
  return undefined;
}

export function visitTokens(
  currentNode: CST.Token,
  callback: (token: CST.Token) => void
): void {
  switch (currentNode.type) {
    case 'document': {
      for (const child of currentNode.start) {
        visitTokens(child, callback);
      }
      if (currentNode.value) {
        visitTokens(currentNode.value, callback);
      }
      if (currentNode.end) {
        for (const child of currentNode.end) {
          visitTokens(child, callback);
        }
      }
      break;
    }
    case 'doc-end':
    case 'alias':
    case 'scalar':
    case 'single-quoted-scalar':
    case 'double-quoted-scalar': {
      callback(currentNode);
      if (currentNode.end) {
        for (const child of currentNode.end) {
          visitTokens(child, callback);
        }
      }
      break;
    }
    case 'block-scalar': {
      for (const prop of currentNode.props) {
        visitTokens(prop, callback);
      }
      callback(currentNode);
      break;
    }
    case 'block-seq':
    case 'block-map': {
      callback(currentNode);

      for (const item of currentNode.items) {
        for (const child of item.start) {
          visitTokens(child, callback);
        }
        if (item.key) {
          visitTokens(item.key, callback);
        }
        if (item.sep) {
          for (const sepToken of item.sep) {
            visitTokens(sepToken, callback);
          }
        }
        if (item.value) {
          visitTokens(item.value, callback);
        }
      }
      break;
    }
    case 'flow-collection': {
      callback(currentNode);
      visitTokens(currentNode.start, callback);
      for (const item of currentNode.items) {
        if (item.key) {
          visitTokens(item.key, callback);
        }
        if (item.value) {
          visitTokens(item.value, callback);
        }
      }
      for (const endToken of currentNode.end) {
        visitTokens(endToken, callback);
      }
      break;
    }
    case 'directive':
    case 'error':
    default: {
      callback(currentNode);
    }
  }
}

export function getSiblingTokenFromMap(
  token: CST.Token,
  tokenMap: WeakMap<CST.Token, CST.Token>,
  includeComments: boolean
): CST.Token | undefined {
  let current = tokenMap.get(token);
  if (includeComments) {
    return current;
  }
  while (current && current.type === 'comment') {
    current = tokenMap.get(current);
  }
  return current;
}

export function processTokens(ast: Root): {
  tokenPrev: WeakMap<CST.Token, CST.Token>;
  tokenNext: WeakMap<CST.Token, CST.Token>;
  comments: CST.SourceToken[];
} {
  const tokenPrev = new WeakMap<CST.Token, CST.Token>();
  const tokenNext = new WeakMap<CST.Token, CST.Token>();
  let firstToken: CST.Token | undefined;
  let middleToken: CST.Token | undefined;
  const comments: CST.SourceToken[] = [];

  for (const rootToken of ast.tokens) {
    visitTokens(rootToken, (token) => {
      const tokenWithSource = getFirstTokenWithSource(token);
      if (tokenWithSource !== token) {
        return;
      }
      if (firstToken && middleToken) {
        tokenPrev.set(middleToken, firstToken);
        tokenNext.set(firstToken, middleToken);
        tokenNext.set(middleToken, token);
      }
      if (!firstToken) {
        firstToken = token;
      } else if (!middleToken) {
        middleToken = token;
      } else {
        firstToken = middleToken;
        middleToken = token;
      }

      if (token.type === 'comment') {
        comments.push(token);
      }
    });

    if (firstToken && middleToken) {
      tokenPrev.set(middleToken, firstToken);
    }
  }

  return {
    tokenPrev,
    tokenNext,
    comments
  };
}

export function isToken(value: unknown): value is CST.Token {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.constructor === Object &&
    typeof (value as CST.Token).type === 'string'
  );
}
