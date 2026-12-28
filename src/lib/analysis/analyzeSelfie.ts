import type { AnalysisProgress, AnalysisResult, FaceApiModule } from './types';
import { sampleFaceSkinTone } from './skinSampling';

type ProgressHandler = (update: AnalysisProgress) => void;
type AnalysisImageInput = HTMLImageElement | HTMLCanvasElement;

const DETECTION_ATTEMPTS = [
	{
		options: { inputSize: 320, scoreThreshold: 0.5 },
		progress: 48,
		stage: 'Detecting face landmarks...'
	},
	{
		options: { inputSize: 512, scoreThreshold: 0.4 },
		progress: 58,
		stage: 'Trying a more detailed face scan...'
	},
	{
		options: { inputSize: 608, scoreThreshold: 0.35 },
		progress: 66,
		stage: 'Retrying with a closer face scan...'
	},
	{
		options: { inputSize: 704, scoreThreshold: 0.3 },
		progress: 74,
		stage: 'Trying a lower-threshold face scan...'
	}
] as const;

type AnalysisErrorCode = 'no_face_detected' | 'skin_sampling_failed' | 'analysis_failed';

export class AnalysisPipelineError extends Error {
	code: AnalysisErrorCode;
	debug?: Record<string, number | string>;

	constructor(code: AnalysisErrorCode, message: string, debug?: Record<string, number | string>) {
		super(message);
		this.name = 'AnalysisPipelineError';
		this.code = code;
		this.debug = debug;
	}
}

function clampChannel(value: number): number {
	return Math.max(0, Math.min(255, Math.round(value)));
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	return canvas;
}

function getSourceDimensions(image: AnalysisImageInput) {
	return {
		height: ('naturalHeight' in image ? image.naturalHeight : image.height) || image.height,
		width: ('naturalWidth' in image ? image.naturalWidth : image.width) || image.width
	};
}

function drawSourceToCanvas(image: AnalysisImageInput): HTMLCanvasElement {
	const { width: imageWidth, height: imageHeight } = getSourceDimensions(image);
	const canvas = createCanvas(imageWidth, imageHeight);
	const ctx = canvas.getContext('2d');

	if (!ctx) {
		throw new AnalysisPipelineError('analysis_failed', 'Could not read the uploaded image.');
	}

	ctx.drawImage(image, 0, 0, imageWidth, imageHeight);
	return canvas;
}

function createEnhancedCanvas(
	sourceCanvas: HTMLCanvasElement,
	settings: { brightnessOffset: number; contrast: number }
): HTMLCanvasElement {
	const canvas = createCanvas(sourceCanvas.width, sourceCanvas.height);
	const ctx = canvas.getContext('2d');
	const sourceCtx = sourceCanvas.getContext('2d');

	if (!ctx || !sourceCtx) {
		throw new AnalysisPipelineError('analysis_failed', 'Could not prepare the uploaded image.');
	}

	const source = sourceCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
	const enhanced = ctx.createImageData(source.width, source.height);
	const { data } = source;
	const output = enhanced.data;

	for (let index = 0; index < data.length; index += 4) {
		output[index] = clampChannel((data[index] - 128) * settings.contrast + 128 + settings.brightnessOffset);
		output[index + 1] = clampChannel(
			(data[index + 1] - 128) * settings.contrast + 128 + settings.brightnessOffset
		);
		output[index + 2] = clampChannel(
			(data[index + 2] - 128) * settings.contrast + 128 + settings.brightnessOffset
		);
		output[index + 3] = data[index + 3];
	}

	ctx.putImageData(enhanced, 0, 0);
	return canvas;
}

// Allocate enhanced images only after the unmodified photo failed.
function* getDetectionVariants(image: AnalysisImageInput) {
	yield { label: 'original', image };
	const source = drawSourceToCanvas(image);
	yield { label: 'shadow_lift', image: createEnhancedCanvas(source, { brightnessOffset: 16, contrast: 1.04 }) };
	yield { label: 'contrast_boost', image: createEnhancedCanvas(source, { brightnessOffset: 6, contrast: 1.16 }) };
}

function getLargestFaceMatch<T extends { detection: { box: { width: number; height: number } } }>(
	matches: T[]
): T | null {
	if (!matches.length) return null;

	return matches.reduce((largest, current) => {
		const currentArea = current.detection.box.width * current.detection.box.height;
		const largestArea = largest.detection.box.width * largest.detection.box.height;
		return currentArea > largestArea ? current : largest;
	});
}

// Run the face detection pipeline and return a sampled RGB skin tone.
export async function analyzeSelfieImage(
	image: AnalysisImageInput,
	faceapi: FaceApiModule,
	onProgress?: ProgressHandler
): Promise<AnalysisResult> {
	if ('decode' in image && typeof image.decode === 'function') {
		await image.decode();
	}

	let result = null;
	let detectionVariant = 'original';
	let detectionAttempts = 0;
	let detectedFaceCount = 0;
	let variantCount = 0;

	for (const variant of getDetectionVariants(image)) {
		variantCount++;
		// Keep the original full sweep. Try each enhanced image once at a moderate size.
		const attempts = variantCount === 1 ? DETECTION_ATTEMPTS : [DETECTION_ATTEMPTS[1]];
		for (const attempt of attempts) {
			detectionAttempts += 1;
			const variantSuffix =
				variantCount === 1 ? '' : ` (${variant.label.replace('_', ' ')} retry)`;
			onProgress?.({ progress: attempt.progress, stage: `${attempt.stage}${variantSuffix}` });
			const matches = await faceapi
				.detectAllFaces(variant.image, new faceapi.TinyFaceDetectorOptions(attempt.options))
				.withFaceLandmarks();

			if (matches.length) {
				result = getLargestFaceMatch(matches);
				detectionVariant = variant.label;
				detectedFaceCount = matches.length;
				break;
			}
		}

		if (result) {
			break;
		}
	}

	if (!result) {
		throw new AnalysisPipelineError(
			'no_face_detected',
			'No face detected. Try a brighter, front-facing photo with your full face visible.',
			{
				detectionAttempts,
				variantCount
			}
		);
	}

	const { width: imageWidth, height: imageHeight } = getSourceDimensions(image);
	const resized = faceapi.resizeResults(result, {
		width: imageWidth,
		height: imageHeight
	});

	const canvas = document.createElement('canvas');
	canvas.width = imageWidth;
	canvas.height = imageHeight;
	const ctx = canvas.getContext('2d');

	if (!ctx) {
		throw new AnalysisPipelineError('analysis_failed', 'Could not read the uploaded image.');
	}

	ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
	onProgress?.({ progress: 70, stage: 'Sampling skin tone...' });

	const rgb = sampleFaceSkinTone(ctx, resized.landmarks.positions);
	if (!rgb) {
		throw new AnalysisPipelineError(
			'skin_sampling_failed',
			'Could not sample skin tone clearly. Try even lighting and keep both cheeks visible.',
			{
				detectedFaceCount,
				detectionAttempts,
				detectionVariant
			}
		);
	}

	return {
		debug: {
			detectedFaceCount,
			detectionAttempts,
			detectionVariant
		},
		rgb
	};
}
