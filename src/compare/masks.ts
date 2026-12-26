import type { MessagePort } from 'node:worker_threads'
import type { CompareOptions } from 'pdf-visual-diff'
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads'

type MaskRegions = CompareOptions['maskRegions']

const WAITING = 0
const READY = 1

export interface RemoteMasks {
  port: MessagePort
  state: Int32Array
}

/** Lets a worker call `maskRegions`, which can't be sent to it */
export class MaskChannel {
  /** Sent to the worker, unless there is nothing to call */
  readonly remote?: RemoteMasks
  readonly transfer: MessagePort[] = []

  private port?: MessagePort
  private failure = Promise.withResolvers<never>()

  /** Rejects if `maskRegions` fails. The worker stays blocked, so it must be terminated */
  readonly failed = this.failure.promise

  constructor(maskRegions: MaskRegions) {
    if (!maskRegions)
      return

    const { port1, port2 } = new MessageChannel()
    const state = new Int32Array(new SharedArrayBuffer(4))

    this.port = port1
    this.remote = { port: port2, state }
    this.transfer = [port2]

    port1.on('message', (page: number) => {
      try {
        port1.postMessage(maskRegions(page))
        Atomics.store(state, 0, READY)
        Atomics.notify(state, 0)
      }
      catch (error) {
        this.failure.reject(error)
      }
    })
  }

  close() {
    this.port?.close()
  }
}

/** Blocks the worker for every page, because `pdf-visual-diff` can't wait for a promise */
export function proxyMasks(remote?: RemoteMasks): MaskRegions {
  if (!remote)
    return

  const { port, state } = remote

  return (page) => {
    Atomics.store(state, 0, WAITING)
    port.postMessage(page)
    Atomics.wait(state, 0, WAITING)

    return receiveMessageOnPort(port)!.message
  }
}
