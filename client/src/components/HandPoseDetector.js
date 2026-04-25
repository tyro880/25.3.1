import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as handPoseDetection from '@tensorflow-models/hand-pose-detection';
import { detectGesture, drawHandSkeleton, GESTURE_NAMES, GESTURE_EMOJIS } from '../utils/gestureUtils';

const HandPoseDetector = ({ onGestureDetected, disabled }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [model, setModel] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentGesture, setCurrentGesture] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const animationFrameRef = useRef(null);

  const loadModel = useCallback(async () => {
    try {
      await tf.ready();
      const detectorConfig = {
        runtime: 'tfjs',
        modelType: 'full',
        maxHands: 1
      };
      const detector = await handPoseDetection.createDetector(
        handPoseDetection.SupportedModels.MediaPipeHands,
        detectorConfig
      );
      setModel(detector);
      setIsLoading(false);
      console.log('HandPose模型加载成功');
    } catch (error) {
      console.error('加载HandPose模型失败:', error);
      setCameraError('手势识别模型加载失败，请刷新页面重试');
      setIsLoading(false);
    }
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        }
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play();
        };
      }
    } catch (error) {
      console.error('访问摄像头失败:', error);
      setCameraError('无法访问摄像头，请确保已授予摄像头权限');
    }
  }, []);

  const detectHand = useCallback(async () => {
    if (!model || !videoRef.current || disabled) {
      animationFrameRef.current = requestAnimationFrame(detectHand);
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState < 2) {
      animationFrameRef.current = requestAnimationFrame(detectHand);
      return;
    }

    try {
      const predictions = await model.estimateHands(video);
      
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (predictions.length > 0) {
        const hand = predictions[0];
        const landmarks = hand.keypoints;
        
        drawHandSkeleton(ctx, landmarks, canvas.width, canvas.height);
        
        const gesture = detectGesture(landmarks);
        if (gesture !== currentGesture) {
          setCurrentGesture(gesture);
          if (onGestureDetected) {
            onGestureDetected(gesture);
          }
        }
      } else {
        if (currentGesture !== null) {
          setCurrentGesture(null);
          if (onGestureDetected) {
            onGestureDetected(null);
          }
        }
      }
    } catch (error) {
      console.error('手势检测错误:', error);
    }

    animationFrameRef.current = requestAnimationFrame(detectHand);
  }, [model, disabled, currentGesture, onGestureDetected]);

  useEffect(() => {
    loadModel();
    startCamera();
  }, [loadModel, startCamera]);

  useEffect(() => {
    if (model && !isLoading) {
      detectHand();
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [model, isLoading, detectHand]);

  if (isLoading) {
    return (
      <div className="camera-section">
        <div className="loading">
          <div className="spinner"></div>
          <p>正在加载手势识别模型...</p>
          <p style={{ fontSize: '0.9rem', marginTop: '10px' }}>首次加载可能需要较长时间</p>
        </div>
      </div>
    );
  }

  if (cameraError) {
    return (
      <div className="camera-section">
        <div className="error">{cameraError}</div>
      </div>
    );
  }

  return (
    <div className="camera-section">
      <h3 className="camera-title">我的摄像头</h3>
      <div className="video-container">
        <video
          ref={videoRef}
          width="400"
          height="300"
          autoPlay
          playsInline
          muted
        />
        <canvas
          ref={canvasRef}
          width="400"
          height="300"
        />
      </div>
      
      <div className="gesture-display">
        <div className="gesture-label">当前手势</div>
        {currentGesture ? (
          <>
            <span className="gesture-emoji">{GESTURE_EMOJIS[currentGesture]}</span>
            <div className="gesture-value">{GESTURE_NAMES[currentGesture]}</div>
          </>
        ) : (
          <div className="gesture-value" style={{ fontSize: '1.5rem' }}>
            请将手放入摄像头
          </div>
        )}
      </div>
    </div>
  );
};

export default HandPoseDetector;
