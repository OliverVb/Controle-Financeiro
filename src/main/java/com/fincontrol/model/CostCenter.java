package com.fincontrol.model;

import java.time.LocalDateTime;

/**
 * Modelo de Centro de Custo
 */
public class CostCenter {
    private String id;
    private String name;
    private String description;
    private String code;
    private String parentId;
    private boolean active;
    private LocalDateTime createdAt;
    
    public CostCenter() {}
    
    public CostCenter(String id, String name, String code) {
        this.id = id;
        this.name = name;
        this.code = code;
    }
    
    // Getters e Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    
    public String getParentId() { return parentId; }
    public void setParentId(String parentId) { this.parentId = parentId; }
    
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
