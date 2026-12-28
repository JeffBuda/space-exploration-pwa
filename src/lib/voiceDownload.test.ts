import { describe, expect, it } from 'vitest';
import { createDownloadMeter } from './voiceDownload';

const progress = (file: string, loaded: number) => ({ status: 'progress', file, loaded, total: 1 });

describe('createDownloadMeter', () => {
  it('reports the loaded share of the whole download across files', () => {
    const meter = createDownloadMeter(100);
    expect(meter(progress('a.onnx', 10))).toBeCloseTo(0.1, 5);
    expect(meter(progress('b.onnx', 30))).toBeCloseTo(0.4, 5);
    expect(meter(progress('a.onnx', 40))).toBeCloseTo(0.7, 5);
  });

  it('never moves backwards', () => {
    const meter = createDownloadMeter(100);
    meter(progress('a.onnx', 50));
    expect(meter(progress('a.onnx', 20))).toBeCloseTo(0.5, 5);
  });

  it('holds back from 100% until the model is ready', () => {
    const meter = createDownloadMeter(100);
    expect(meter(progress('a.onnx', 500))).toBeCloseTo(0.99, 5);
  });

  it('ignores events that are not byte progress', () => {
    const meter = createDownloadMeter(100);
    expect(meter({ status: 'initiate', file: 'a.onnx' })).toBeNull();
    expect(meter({ status: 'progress', file: 'a.onnx' })).toBeNull();
    expect(meter({ status: 'progress', loaded: 3 })).toBeNull();
    expect(meter(null)).toBeNull();
    expect(meter('progress')).toBeNull();
  });
});
