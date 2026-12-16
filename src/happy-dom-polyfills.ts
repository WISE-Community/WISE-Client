if (Reflect.has(window, 'happyDOM')) {
  makeObserverMethodsEnumerable(MutationObserver.prototype);
  makeObserverMethodsEnumerable(IntersectionObserver.prototype);

  if (!window.alert) {
    window.alert = () => {};
  }
  if (!window.confirm) {
    window.confirm = () => false;
  }
}

function makeObserverMethodsEnumerable(observerPrototype: object): void {
  let prototype: object = observerPrototype;
  while (prototype && prototype !== Object.prototype) {
    for (const method of ['observe', 'disconnect', 'takeRecords', 'unobserve']) {
      makeMethodEnumerable(prototype, method);
    }
    prototype = Object.getPrototypeOf(prototype);
  }
}

function makeMethodEnumerable(prototype: object, method: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(prototype, method);
  if (descriptor) {
    Object.defineProperty(prototype, method, { ...descriptor, enumerable: true });
  }
}
