declare module "@fnproject/fdk" {
  const fdk: {
    handle: (fn: (...args: any[]) => any) => void;
  };

  export default fdk;
}
